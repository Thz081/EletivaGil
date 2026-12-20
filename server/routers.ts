

import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { classrooms, electives, enrollments, students } from "../drizzle/schema";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import {
  countEnrollmentsByElective,
  createStudentSession,
  deleteStudentSession,
  enrollStudent,
  getAllClassrooms,
  getAllElectives,
  getAllEnrollmentCounts,
  getAllStudents,
  getClassroomById,
  getDb,
  getElectiveById,
  getElectivesByYear,
  getEnrollmentCountsForYear,
  getEnrollmentsByElective,
  getEnrollmentsByStudent,
  getEnrollmentsWithStudentsByElective,
  getFullEnrollmentReport,
  getStudentByMatricula,
  getStudentById,
  getStudentSessionByToken,
  isStudentEnrolled,
  unenrollStudent,
  updateElective,
  upsertUser,
} from "./db";
import {
  getEnrollmentPeriodByYear,
  isEnrollmentPeriodActive,
  getStudentEnrollment,
  getAllEnrollmentPeriods,
  createEnrollmentPeriod,
  updateEnrollmentPeriod,
} from "./db-extended";
import { adminExtendedRouter } from "./routers-extended";

// Lazy import to avoid circular dependency at module load time
async function broadcast() {
  try {
    const { broadcastVacancies } = await import("./_core/index");
    await broadcastVacancies();
  } catch (_) {}
}

// ─── Elective limits per year (UPDATED: Each student can only have 1 elective) ──
const ELECTIVE_LIMITS: Record<number, number> = { 1: 1, 2: 1, 3: 1 };

// ─── Student Auth Context ─────────────────────────────────────────────────────
// We store student session in a separate cookie: "student_session"
const STUDENT_COOKIE = "student_session";

function getStudentFromCookies(req: any): string | undefined {
  const raw = req.headers?.cookie ?? "";
  const parts = raw.split(";").map((s: string) => s.trim());
  for (const part of parts) {
    const [key, ...rest] = part.split("=");
    if (key?.trim() === STUDENT_COOKIE) return rest.join("=").trim();
  }
  return undefined;
}

// ─── Student-protected procedure ─────────────────────────────────────────────
const studentProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const token = getStudentFromCookies(ctx.req);
  if (!token) throw new TRPCError({ code: "UNAUTHORIZED", message: "Não autenticado" });

  const session = await getStudentSessionByToken(token);
  if (!session || new Date() > session.expiresAt) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sessão expirada" });
  }

  const student = await getStudentById(session.studentId);
  if (!student) throw new TRPCError({ code: "UNAUTHORIZED", message: "Aluno não encontrado" });

  return next({ ctx: { ...ctx, student } });
});

const adminProcedure = publicProcedure.use(async ({ ctx, next }) => {
  if (ctx.user?.role === "admin") return next();

  const token = getStudentFromCookies(ctx.req);
  if (token) {
    const session = await getStudentSessionByToken(token);
    if (session && session.expiresAt > new Date()) {
      const student = await getStudentById(session.studentId);
      if (student?.isAdmin) return next();
    }
  }
  throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito a administradores" });
});

// ─── App Router ───────────────────────────────────────────────────────────────
export const appRouter = router({
  system: systemRouter,

  // Manus OAuth (kept for admin access via Manus)
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ─── Student Auth ─────────────────────────────────────────────────────────
  studentAuth: router({
    login: publicProcedure
      .input(
        z.object({
          matricula: z.string().min(1),
          birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato: AAAA-MM-DD"),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const student = await getStudentByMatricula(input.matricula.trim().toUpperCase());
        if (!student) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Matrícula não encontrada" });
        }

        // Check if student is from 1A ADM or 1B ADM (blocked from login)
        const classroom = await getClassroomById(student.classroomId);
        if (classroom && classroom.year === 1 && classroom.track === "DS") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Sua turma não pode se inscrever em eletivas",
          });
        }

        // Compare birth date — MySQL DATE columns come back as Date objects at midnight UTC
        // We compare the UTC date string (which is what was stored) against the input
        let storedDate: string;
        if (student.birthDate instanceof Date) {
          // The date was stored as YYYY-MM-DD; MySQL returns it as midnight UTC
          // Use UTC parts to get the original stored date
          const d = student.birthDate;
          const y = d.getUTCFullYear();
          const m = String(d.getUTCMonth() + 1).padStart(2, "0");
          const day = String(d.getUTCDate()).padStart(2, "0");
          storedDate = `${y}-${m}-${day}`;
          // Also try local date in case of timezone difference
          const yL = d.getFullYear();
          const mL = String(d.getMonth() + 1).padStart(2, "0");
          const dayL = String(d.getDate()).padStart(2, "0");
          const localDate = `${yL}-${mL}-${dayL}`;
          if (localDate === input.birthDate) storedDate = localDate;
        } else {
          storedDate = String(student.birthDate).split("T")[0];
        }

        if (storedDate !== input.birthDate) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Data de nascimento incorreta" });
        }

        const token = nanoid(48);
        const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000); // 8h
        await createStudentSession(student.id, token, expiresAt);

        // Set cookie
        const isSecure = ctx.req.protocol === "https" || ctx.req.headers["x-forwarded-proto"] === "https";
        ctx.res.cookie(STUDENT_COOKIE, token, {
          httpOnly: true,
          secure: isSecure,
          sameSite: isSecure ? "none" : "lax",
          path: "/",
          maxAge: 8 * 60 * 60 * 1000,
        });

        const classroomData = await getClassroomById(student.classroomId);
        return { success: true, student: { ...student, classroom: classroomData } };
      }),

    logout: publicProcedure.mutation(async ({ ctx }) => {
      const token = getStudentFromCookies(ctx.req);
      if (token) await deleteStudentSession(token);
      ctx.res.clearCookie(STUDENT_COOKIE, { path: "/" });
      return { success: true };
    }),

    me: publicProcedure.query(async ({ ctx }) => {
      const token = getStudentFromCookies(ctx.req);
      if (!token) return null;

      const session = await getStudentSessionByToken(token);
      if (!session || new Date() > session.expiresAt) return null;

      const student = await getStudentById(session.studentId);
      if (!student) return null;

      const classroomData = await getClassroomById(student.classroomId);
      return { ...student, classroom: classroomData };
    }),
  }),

  // ─── Classrooms ───────────────────────────────────────────────────────────
  classrooms: router({
    list: publicProcedure.query(getAllClassrooms),
  }),

  // ─── Electives ────────────────────────────────────────────────────────────
  electives: router({
    listByYear: publicProcedure
      .input(z.object({ year: z.number().int().min(1).max(3) }))
      .query(async ({ input }) => {
        const electiveList = await getElectivesByYear(input.year);
        const counts = await getEnrollmentCountsForYear(input.year);
        return electiveList.map((e) => ({
          ...e,
          enrolledCount: counts[e.id] ?? 0,
          isFull: (counts[e.id] ?? 0) >= e.maxStudents,
        }));
      }),

    listAll: publicProcedure.query(async () => {
      const electiveList = await getAllElectives();
      const counts = await getAllEnrollmentCounts();
      return electiveList.map((e) => ({
        ...e,
        enrolledCount: counts[e.id] ?? 0,
        isFull: (counts[e.id] ?? 0) >= e.maxStudents,
      }));
    }),

    myEnrollment: studentProcedure.query(async ({ ctx }) => {
      const student = (ctx as any).student;
      const enrollment = await getStudentEnrollment(student.id);
      return enrollment ?? null;
    }),

    // Get enrollment period for the student's year
    enrollmentPeriod: studentProcedure.query(async ({ ctx }) => {
      const student = (ctx as any).student;
      const classroom = await getClassroomById(student.classroomId);
      if (!classroom) return null;
      return getEnrollmentPeriodByYear(classroom.year);
    }),

    // Check if enrollment period is active
    isEnrollmentOpen: studentProcedure.query(async ({ ctx }) => {
      const student = (ctx as any).student;
      const classroom = await getClassroomById(student.classroomId);
      if (!classroom) return false;
      return isEnrollmentPeriodActive(classroom.year);
    }),
  }),

  // ─── Enrollment ───────────────────────────────────────────────────────────
  enrollment: router({
    enroll: studentProcedure
      .input(z.object({ electiveId: z.number().int() }))
      .mutation(async ({ input, ctx }) => {
        const student = (ctx as any).student;
        const classroom = await getClassroomById(student.classroomId);
        if (!classroom) throw new TRPCError({ code: "NOT_FOUND", message: "Turma não encontrada" });

        // Check if enrollment period is active
        const isOpen = await isEnrollmentPeriodActive(classroom.year);
        if (!isOpen) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Período de inscrição não está aberto",
          });
        }

        const elective = await getElectiveById(input.electiveId);
        if (!elective || !elective.isActive) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Eletiva não encontrada" });
        }

        // Check year match
        if (elective.year !== classroom.year) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `Esta eletiva é para o ${elective.year}° ano. Você está no ${classroom.year}° ano.`,
          });
        }

        // Check track match
        if (elective.track !== classroom.track) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: `Esta eletiva é para o track ${elective.track}. Você está no track ${classroom.track}.`,
          });
        }

        // Check if already enrolled (UPDATED: Each student can only be in 1 elective)
        const alreadyEnrolled = await isStudentEnrolled(student.id, input.electiveId);
        if (alreadyEnrolled) {
          throw new TRPCError({ code: "CONFLICT", message: "Você já está inscrito nesta eletiva" });
        }

        // Check if student is already enrolled in ANY elective (UPDATED: limit is 1)
        const myEnrollments = await getEnrollmentsByStudent(student.id);
        if (myEnrollments.length > 0) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Você já está inscrito em uma eletiva. Desinscreva-se primeiro para escolher outra.",
          });
        }

        // Check capacity
        const count = await countEnrollmentsByElective(input.electiveId);
        if (count >= elective.maxStudents) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `A eletiva "${elective.name}" está com vagas esgotadas (${elective.maxStudents}/${elective.maxStudents})`,
          });
        }

        await enrollStudent(student.id, input.electiveId);
        await broadcast();
        return { success: true };
      }),

    unenroll: studentProcedure
      .input(z.object({ electiveId: z.number().int() }))
      .mutation(async ({ input, ctx }) => {
        const student = (ctx as any).student;
        const enrolled = await isStudentEnrolled(student.id, input.electiveId);
        if (!enrolled) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Você não está inscrito nesta eletiva" });
        }
        await unenrollStudent(student.id, input.electiveId);
        await broadcast();
        return { success: true };
      }),
  }),

  // ─── Admin ────────────────────────────────────────────────────────────────
  admin: router({
    listElectives: adminProcedure.query(async () => {
      const electiveList = await getAllElectives();
      const counts = await getAllEnrollmentCounts();
      return electiveList.map((e) => ({
        ...e,
        enrolledCount: counts[e.id] ?? 0,
        isFull: (counts[e.id] ?? 0) >= e.maxStudents,
      }));
    }),

    listStudentsInElective: adminProcedure
      .input(z.object({ electiveId: z.number().int() }))
      .query(async ({ input }) => {
        const rows = await getEnrollmentsWithStudentsByElective(input.electiveId);
        const allClassrooms = await getAllClassrooms();
        const classroomMap: Record<number, (typeof allClassrooms)[0]> = {};
        for (const c of allClassrooms) classroomMap[c.id] = c;

        return rows.map((r) => ({
          ...r,
          classroom: classroomMap[r.classroomId],
        }));
      }),

    updateElective: adminProcedure
      .input(
        z.object({
          id: z.number().int(),
          name: z.string().min(1).optional(),
          teacherName: z.string().min(1).optional(),
          description: z.string().optional(),
          maxStudents: z.number().int().min(1).max(100).optional(),
          isActive: z.boolean().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await updateElective(id, data);
        return { success: true };
      }),

    listAllStudents: adminProcedure.query(async () => {
      const allStudents = await getAllStudents();
      const allClassrooms = await getAllClassrooms();
      const classroomMap: Record<number, (typeof allClassrooms)[0]> = {};
      for (const c of allClassrooms) classroomMap[c.id] = c;
      return allStudents.map((s) => ({ ...s, classroom: classroomMap[s.classroomId] }));
    }),

    fullReport: adminProcedure.query(getFullEnrollmentReport),

    // ─── Enrollment Period Management ────────────────────────────────────
    getPeriods: adminProcedure.query(async () => {
      return getAllEnrollmentPeriods();
    }),

    createPeriod: adminProcedure
      .input(
        z.object({
          year: z.number().int().min(1).max(3),
          startDate: z.string(),
          endDate: z.string(),
        })
      )
      .mutation(async ({ input }) => {
        await createEnrollmentPeriod({
          year: input.year,
          startDate: new Date(input.startDate),
          endDate: new Date(input.endDate),
          isActive: true,
        });
        return { success: true };
      }),

    updatePeriod: adminProcedure
      .input(
        z.object({
          id: z.number().int(),
          startDate: z.string().optional(),
          endDate: z.string().optional(),
          isActive: z.boolean().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, startDate, endDate, isActive } = input;
        await updateEnrollmentPeriod(id, {
          ...(startDate ? { startDate: new Date(startDate) } : {}),
          ...(endDate ? { endDate: new Date(endDate) } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
        });
        return { success: true };
      }),
  }),

  // ─── Extended Admin Router (Manus admin only) ──────────────────────────────
  adminExtended: adminExtendedRouter,
});

export type AppRouter = typeof appRouter;


