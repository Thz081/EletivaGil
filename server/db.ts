import { and, eq, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  classrooms,
  electives,
  enrollments,
  studentSessions,
  students,
  users,
  type Classroom,
  type Elective,
  type Enrollment,
  type InsertElective,
  type Student,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── Users (Manus OAuth) ─────────────────────────────────────────────────────
export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;

  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    const value = user[field];
    if (value === undefined) continue;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0] ?? undefined;
}

// ─── Students ────────────────────────────────────────────────────────────────
export async function getStudentByMatricula(matricula: string): Promise<Student | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(students).where(eq(students.matricula, matricula)).limit(1);
  return result[0] ?? undefined;
}

export async function getStudentById(id: number): Promise<Student | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(students).where(eq(students.id, id)).limit(1);
  return result[0] ?? undefined;
}

/** Lista os alunos com a turma e a eletiva escolhida, sem a data de nascimento. */
export async function getStudentsWithEnrollment() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: students.id,
      name: students.name,
      matricula: students.matricula,
      classroomName: classrooms.name,
      year: classrooms.year,
      track: classrooms.track,
      section: classrooms.section,
      electiveId: electives.id,
      electiveName: electives.name,
    })
    .from(students)
    .innerJoin(classrooms, eq(students.classroomId, classrooms.id))
    .leftJoin(enrollments, eq(enrollments.studentId, students.id))
    .leftJoin(electives, eq(enrollments.electiveId, electives.id))
    .orderBy(classrooms.year, classrooms.track, classrooms.section, students.name);
}

// ─── Classrooms ──────────────────────────────────────────────────────────────
export async function getAllClassrooms(): Promise<Classroom[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(classrooms);
}

export async function getClassroomById(id: number): Promise<Classroom | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(classrooms).where(eq(classrooms.id, id)).limit(1);
  return result[0] ?? undefined;
}

// ─── Electives ───────────────────────────────────────────────────────────────
export async function getAllElectives(): Promise<Elective[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(electives).where(eq(electives.isActive, true));
}

/** Inclui as eletivas desativadas, para a administração poder reativá-las. */
export async function getElectivesForAdmin(): Promise<Elective[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(electives);
}

export async function getElectivesByYear(year: number, track?: Elective["track"]): Promise<Elective[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(electives)
    .where(and(
      eq(electives.year, year),
      eq(electives.isActive, true),
      track ? eq(electives.track, track) : undefined
    ));
}

export async function getElectiveById(id: number): Promise<Elective | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(electives).where(eq(electives.id, id)).limit(1);
  return result[0] ?? undefined;
}

export async function updateElective(
  id: number,
  data: Partial<Pick<Elective, "name" | "teacherName" | "description" | "maxStudents" | "isActive">>
) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");
  return db.transaction(async tx => {
    const [atual] = await tx.select().from(electives).where(eq(electives.id, id)).for("update");
    if (!atual) return { status: "ausente" } as const;
    if (data.maxStudents !== undefined) {
      const [row] = await tx.select({ total: sql<number>`count(*)` }).from(enrollments)
        .where(eq(enrollments.electiveId, id));
      if (Number(row.total) > data.maxStudents) {
        return { status: "lotada", inscritos: Number(row.total) } as const;
      }
    }
    await tx.update(electives).set(data).where(eq(electives.id, id));
    return { status: "salva" } as const;
  });
}

export async function createElective(data: InsertElective): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.insert(electives).values(data);
}

// ─── Enrollments ─────────────────────────────────────────────────────────────
export async function getEnrollmentsByStudent(studentId: number): Promise<Enrollment[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(enrollments).where(eq(enrollments.studentId, studentId));
}

export async function getEnrollmentsByElective(electiveId: number): Promise<Enrollment[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(enrollments).where(eq(enrollments.electiveId, electiveId));
}

export async function countEnrollmentsByElective(electiveId: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const result = await db
    .select({ count: sql<number>`count(*)` })
    .from(enrollments)
    .where(eq(enrollments.electiveId, electiveId));
  return Number(result[0]?.count ?? 0);
}

export async function getAllEnrollmentCounts(): Promise<Record<number, number>> {
  const db = await getDb();
  if (!db) return {};
  const result = await db
    .select({
      electiveId: enrollments.electiveId,
      count: sql<number>`count(*)`,
    })
    .from(enrollments)
    .groupBy(enrollments.electiveId);
  const counts: Record<number, number> = {};
  for (const row of result) {
    counts[row.electiveId] = Number(row.count);
  }
  return counts;
}

export async function enrollStudent(studentId: number, electiveId: number) {
  const db = await getDb();
  if (!db) throw new Error("Banco indisponível");

  return db.transaction(async tx => {
    // A primeira leitura comum deve acontecer só depois de obter o bloqueio.
    const [elective] = await tx.select().from(electives)
      .where(eq(electives.id, electiveId)).for("update");
    if (!elective?.isActive) return "unavailable" as const;

    const [row] = await tx.select({ total: sql<number>`count(*)` })
      .from(enrollments).where(eq(enrollments.electiveId, electiveId));
    if (Number(row.total) >= elective.maxStudents) return "full" as const;

    // O índice único do aluno decide quando dois cliques chegam juntos
    const [resultado] = await tx.insert(enrollments).ignore().values({ studentId, electiveId });
    return resultado.affectedRows === 1 ? ("enrolled" as const) : ("already_enrolled" as const);
  });
}

export async function unenrollStudent(studentId: number, electiveId: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db
    .delete(enrollments)
    .where(and(eq(enrollments.studentId, studentId), eq(enrollments.electiveId, electiveId)));
}

export async function isStudentEnrolled(studentId: number, electiveId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .select()
    .from(enrollments)
    .where(and(eq(enrollments.studentId, studentId), eq(enrollments.electiveId, electiveId)))
    .limit(1);
  return result.length > 0;
}

export async function getEnrollmentsWithStudentsByElective(electiveId: number) {
  const db = await getDb();
  if (!db) return [];
  const result = await db
    .select({
      enrollmentId: enrollments.id,
      enrolledAt: enrollments.enrolledAt,
      studentId: students.id,
      studentName: students.name,
      studentMatricula: students.matricula,
      classroomId: students.classroomId,
    })
    .from(enrollments)
    .innerJoin(students, eq(enrollments.studentId, students.id))
    .where(eq(enrollments.electiveId, electiveId));
  return result;
}

export async function getFullEnrollmentReport() {
  const db = await getDb();
  if (!db) return [];
  const result = await db
    .select({
      enrollmentId: enrollments.id,
      enrolledAt: enrollments.enrolledAt,
      studentId: students.id,
      studentName: students.name,
      studentMatricula: students.matricula,
      classroomId: students.classroomId,
      classroomName: classrooms.name,
      classroomYear: classrooms.year,
      classroomTrack: classrooms.track,
      classroomSection: classrooms.section,
      electiveId: electives.id,
      electiveName: electives.name,
      teacherName: electives.teacherName,
      electiveYear: electives.year,
    })
    .from(enrollments)
    .innerJoin(students, eq(enrollments.studentId, students.id))
    .innerJoin(classrooms, eq(students.classroomId, classrooms.id))
    .innerJoin(electives, eq(enrollments.electiveId, electives.id));
  return result;
}

// ─── Student Sessions ────────────────────────────────────────────────────────
export async function createStudentSession(studentId: number, token: string, expiresAt: Date) {
  const db = await getDb();
  if (!db) return;
  await db.delete(studentSessions).where(lt(studentSessions.expiresAt, new Date()));
  await db.insert(studentSessions).values({ studentId, token, expiresAt });
}

export async function getStudentSessionByToken(token: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(studentSessions)
    .where(eq(studentSessions.token, token))
    .limit(1);
  return result[0] ?? undefined;
}

export async function deleteStudentSession(token: string) {
  const db = await getDb();
  if (!db) return;
  await db.delete(studentSessions).where(eq(studentSessions.token, token));
}
