import { drizzle } from "drizzle-orm/mysql2";
import { and, asc, desc, eq, gt, gte, lt, ne, sql } from "drizzle-orm";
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

export async function createEnrollmentPeriod(data: InsertEnrollmentPeriod): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.insert(enrollmentPeriods).values(data);
}

export async function updateEnrollmentPeriod(
  id: number,
  data: Partial<Pick<EnrollmentPeriod, "startDate" | "endDate" | "isActive">>
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.update(enrollmentPeriods).set(data).where(eq(enrollmentPeriods.id, id));
}

// ─── Elective Extended Functions ─────────────────────────────────────────────
export async function createElectiveExtended(data: InsertElective): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not initialized");
  const result = await db.insert(electives).values(data);
  return result[0].insertId;
}

export async function deleteElective(id: number): Promise<void> {
  const db = await getDb();
  if (!db) return;
  await db.transaction(async tx => {
    await tx.delete(enrollments).where(eq(enrollments.electiveId, id));
    await tx.delete(electives).where(eq(electives.id, id));
  });
}

export async function getElectivesByYearAndTrack(year: number, track: "ADM" | "DS"): Promise<any[]> {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(electives)
    .where(and(eq(electives.year, year), eq(electives.track, track), eq(electives.isActive, true)));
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

export async function getAuditLogs(limit = 100): Promise<any[]> {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(limit);
}
