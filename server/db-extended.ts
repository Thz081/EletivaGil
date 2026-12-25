import { and, asc, desc, eq, gt, gte, inArray, lt, ne, sql } from "drizzle-orm";
import {
  enrollmentPeriods,
  electives,
  enrollments,
  students,
  auditLogs,
  type InsertEnrollmentPeriod,
  type EnrollmentPeriod,
  type InsertElective,
} from "../drizzle/schema";
import { getDb } from "./db";

// ─── Enrollment Period Functions ─────────────────────────────────────────────
export async function getEnrollmentPeriodByYear(year: number): Promise<EnrollmentPeriod | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(enrollmentPeriods)
    .where(and(
      eq(enrollmentPeriods.year, year),
      eq(enrollmentPeriods.isActive, true),
      gte(enrollmentPeriods.endDate, new Date())
    ))
    .orderBy(asc(enrollmentPeriods.startDate))
    .limit(1);
  return result[0] ?? undefined;
}

export async function isEnrollmentPeriodActive(year: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const now = new Date();
  const period = await db
    .select()
    .from(enrollmentPeriods)
    .where(
      and(
        eq(enrollmentPeriods.year, year),
        eq(enrollmentPeriods.isActive, true),
        lt(enrollmentPeriods.startDate, now),
        gt(enrollmentPeriods.endDate, now)
      )
    )
    .limit(1);
  return period.length > 0;
}

export async function getAllEnrollmentPeriods(): Promise<EnrollmentPeriod[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(enrollmentPeriods);
}

type AlteracaoPeriodo = Partial<Pick<EnrollmentPeriod, "startDate" | "endDate" | "isActive">>;
type Periodo = { novo: InsertEnrollmentPeriod } | { id: number; dados: AlteracaoPeriodo };

export async function salvarPeriodo(input: Periodo) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");

  // A tabela é pequena. Trave os períodos na mesma ordem até concluir a gravação.
  const gravar = () => db.transaction(async tx => {
    const todos = await tx.select().from(enrollmentPeriods).orderBy(asc(enrollmentPeriods.id)).for("update");
    const atual = "id" in input ? todos.find(p => p.id === input.id) : undefined;
    if ("id" in input && !atual) return "ausente" as const;
    const periodo = "novo" in input ? input.novo : { ...atual!, ...input.dados };
    if (periodo.startDate >= periodo.endDate) return "invalido" as const;
    if (periodo.isActive !== false && todos.some(p =>
      p.id !== atual?.id && p.isActive && p.year === periodo.year &&
      p.startDate < periodo.endDate && p.endDate > periodo.startDate
    )) return "conflito" as const;

    if ("novo" in input) await tx.insert(enrollmentPeriods).values(input.novo);
    else await tx.update(enrollmentPeriods).set(input.dados).where(eq(enrollmentPeriods.id, input.id));
    return "salvo" as const;
  }, { isolationLevel: "repeatable read" });

  try {
    return await gravar();
  } catch (erro) {
    // Na primeira inserção duas transações podem travar a mesma lacuna do índice.
    const falha = erro as { code?: string; cause?: { code?: string } };
    if ((falha.cause?.code ?? falha.code) !== "ER_LOCK_DEADLOCK") throw erro;
    return gravar();
  }
}

// ─── Elective Extended Functions ─────────────────────────────────────────────
export async function createElectiveExtended(data: InsertElective): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not initialized");
  const result = await db.insert(electives).values(data);
  return result[0].insertId;
}

export async function deleteElective(id: number): Promise<"deleted" | "has_students"> {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");
  return db.transaction(async tx => {
    await tx.select().from(electives).where(eq(electives.id, id)).for("update");
    const [inscrito] = await tx.select().from(enrollments).where(eq(enrollments.electiveId, id)).limit(1);
    if (inscrito) return "has_students" as const;
    await tx.delete(electives).where(eq(electives.id, id));
    return "deleted" as const;
  });
}

// ─── Student Enrollment Management ───────────────────────────────────────────
export async function getStudentEnrollment(studentId: number): Promise<any | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select({
      enrollmentId: enrollments.id,
      electiveId: enrollments.electiveId,
      electiveName: electives.name,
      teacherName: electives.teacherName,
      enrolledAt: enrollments.enrolledAt,
    })
    .from(enrollments)
    .innerJoin(electives, eq(enrollments.electiveId, electives.id))
    .where(eq(enrollments.studentId, studentId))
    .limit(1);
  return result[0] ?? undefined;
}

export async function moveStudentToElective(studentId: number, newElectiveId: number) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");

  // A troca só vale por inteiro: sem vaga no destino, o aluno continua onde estava
  return db.transaction(async tx => {
    const [elective] = await tx.select().from(electives)
      .where(eq(electives.id, newElectiveId)).for("update");
    if (!elective?.isActive) return "unavailable" as const;

    const [{ total }] = await tx.select({ total: sql<number>`count(*)` }).from(enrollments)
      .where(and(eq(enrollments.electiveId, newElectiveId), ne(enrollments.studentId, studentId)));
    if (Number(total) >= elective.maxStudents) return "full" as const;

    await tx.delete(enrollments).where(eq(enrollments.studentId, studentId));
    await tx.insert(enrollments).values({ studentId, electiveId: newElectiveId });
    return "moved" as const;
  });
}

export async function removeStudentFromElective(studentId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.delete(enrollments).where(eq(enrollments.studentId, studentId));
}

// ─── Audit Log Functions ────────────────────────────────────────────────────
export async function logAuditAction(
  action: string,
  admin: { userId?: number; studentId?: number },
  targetId: number | undefined,
  targetType: string,
  details?: any
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.insert(auditLogs).values({
    action,
    adminId: admin.userId,
    targetId,
    targetType,
    details: JSON.stringify({ ...details, adminStudentId: admin.studentId }),
  });
}

type Detalhes = { adminStudentId?: number; electiveId?: number; name?: string } & Record<string, unknown>;

/** Traduz os ids do histórico em nomes, para a coordenação entender o que mudou. */
export async function getAuditLogs(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(limit);
  const registros = logs.map(log => ({ ...log, details: JSON.parse(log.details ?? "{}") as Detalhes }));

  const idsDeAlunos = registros.flatMap(({ details, targetId, targetType }) => [
    details.adminStudentId, targetType === "student" ? targetId : undefined,
  ]).filter((id): id is number => typeof id === "number");
  const idsDeEletivas = registros.flatMap(({ details, targetId, targetType }) => [
    details.electiveId, targetType === "elective" ? targetId : undefined,
  ]).filter((id): id is number => typeof id === "number");

  const alunos = idsDeAlunos.length === 0 ? [] : await db
    .select({ id: students.id, name: students.name }).from(students).where(inArray(students.id, idsDeAlunos));
  const listaDeEletivas = idsDeEletivas.length === 0 ? [] : await db
    .select({ id: electives.id, name: electives.name }).from(electives).where(inArray(electives.id, idsDeEletivas));
  const nomeDoAluno = new Map(alunos.map(a => [a.id, a.name]));
  const nomeDaEletiva = new Map(listaDeEletivas.map(e => [e.id, e.name]));

  return registros.map(({ id, action, targetId, targetType, details, createdAt }) => ({
    id,
    action,
    createdAt,
    admin: nomeDoAluno.get(details.adminStudentId ?? 0) ?? "Conta administrativa",
    student: targetType === "student" ? nomeDoAluno.get(targetId ?? 0) ?? null : null,
    elective: nomeDaEletiva.get(details.electiveId ?? (targetType === "elective" ? targetId ?? 0 : 0)) ?? details.name ?? null,
  }));
}
