

import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { classrooms, electives, enrollments, students } from "../drizzle/schema";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { adminProcedure, getSessionStudent, getStudentToken, isAdmin, STUDENT_COOKIE, studentProcedure } from "./session";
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
  getElectivesForAdmin,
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
import { limparFalhas, minutosDeEspera, registrarFalha } from "./login-limit";

// Lazy import to avoid circular dependency at module load time
async function broadcast() {
  try {
    const { broadcastVacancies } = await import("./_core/index");
    await broadcastVacancies();
  } catch (_) {}
}

// ─── Elective limits per year (UPDATED: Each student can only have 1 elective) ──
const ELECTIVE_LIMITS: Record<number, number> = { 1: 1, 2: 1, 3: 1 };

// A mesma resposta nos dois casos não revela quais matrículas existem
const DADOS_INCORRETOS = "Matrícula ou data de nascimento incorreta";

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
          matricula: z.string().min(1).max(20),
          birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato: AAAA-MM-DD"),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const matricula = input.matricula.trim().toUpperCase();
        const espera = minutosDeEspera(matricula);
        if (espera > 0) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Muitas tentativas. Aguarde ${espera} min e tente de novo.`,
          });
        }

        const student = await getStudentByMatricula(matricula);
        if (!student) {
          registrarFalha(matricula);
          throw new TRPCError({ code: "UNAUTHORIZED", message: DADOS_INCORRETOS });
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
          registrarFalha(matricula);
          throw new TRPCError({ code: "UNAUTHORIZED", message: DADOS_INCORRETOS });
        }

        limparFalhas(matricula);

        // As turmas do 1º ano de DS não participam das eletivas
        const classroom = await getClassroomById(student.classroomId);
        if (classroom?.year === 1 && classroom.track === "DS" && !student.isAdmin) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Sua turma não pode se inscrever em eletivas",
          });
        }

        const token = nanoid(48);
        const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000); // 8h
        await createStudentSession(student.id, token, expiresAt);

        // Set cookie
        const isSecure = ctx.req.protocol === "https" || ctx.req.headers["x-forwarded-proto"] === "https";
        ctx.res.cookie(STUDENT_COOKIE, token, {
          httpOnly: true,
          secure: isSecure,
          sameSite: "lax",
          path: "/",
          maxAge: 8 * 60 * 60 * 1000,
        });

        const classroomData = await getClassroomById(student.classroomId);
        return { success: true, isAdmin: student.isAdmin, classroom: classroomData };
      }),

    logout: publicProcedure.mutation(async ({ ctx }) => {
      const token = getStudentToken(ctx.req);
      if (token) await deleteStudentSession(token);
      ctx.res.clearCookie(STUDENT_COOKIE, { path: "/" });
      return { success: true };
    }),

    me: publicProcedure.query(async ({ ctx }) => {
      const student = await getSessionStudent(ctx.req);
      if (!student) return null;

      const classroomData = await getClassroomById(student.classroomId);
      const { id, name, matricula, isAdmin } = student;
      return { id, name, matricula, isAdmin, classroom: classroomData };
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
        const counts = await getAllEnrollmentCounts();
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

    // Eletivas que o aluno pode escolher, conforme o ano e o curso da turma
    available: studentProcedure.query(async ({ ctx }) => {
      const classroom = await getClassroomById(ctx.student.classroomId);
      if (!classroom) return [];
      const electiveList = await getElectivesByYear(classroom.year, classroom.track);
      const counts = await getAllEnrollmentCounts();
      return electiveList.map((e) => ({
        ...e,
        enrolledCount: counts[e.id] ?? 0,
        isFull: (counts[e.id] ?? 0) >= e.maxStudents,
      }));
    }),

    myEnrollment: studentProcedure.query(async ({ ctx }) => {
      const { student } = ctx;
      const enrollment = await getStudentEnrollment(student.id);
      return enrollment ?? null;
    }),

    // Get enrollment period for the student's year
    enrollmentPeriod: studentProcedure.query(async ({ ctx }) => {
      const { student } = ctx;
      const classroom = await getClassroomById(student.classroomId);
      if (!classroom) return null;
      return getEnrollmentPeriodByYear(classroom.year);
    }),

    // Check if enrollment period is active
    isEnrollmentOpen: studentProcedure.query(async ({ ctx }) => {
      const { student } = ctx;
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
        const { student } = ctx;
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

        const result = await enrollStudent(student.id, input.electiveId);
        if (result === "unavailable") {
          throw new TRPCError({ code: "NOT_FOUND", message: "Eletiva indisponível" });
        }
        if (result === "already_enrolled") {
          throw new TRPCError({ code: "CONFLICT", message: "Você já está inscrito em uma eletiva" });
        }
        if (result === "full") {
          throw new TRPCError({
            code: "CONFLICT",
            message: `A eletiva "${elective.name}" está com vagas esgotadas`,
          });
        }

        await broadcast();
        return { success: true };
      }),

    unenroll: studentProcedure
      .input(z.object({ electiveId: z.number().int() }))
      .mutation(async ({ input, ctx }) => {
        const { student } = ctx;
        const enrolled = await isStudentEnrolled(student.id, input.electiveId);
        if (!enrolled) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Você não está inscrito nesta eletiva" });
        }
        const classroom = await getClassroomById(student.classroomId);
        if (!classroom || !(await isEnrollmentPeriodActive(classroom.year))) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "O período de inscrição terminou. Procure a coordenação para mudar sua eletiva.",
          });
        }
        await unenrollStudent(student.id, input.electiveId);
        await broadcast();
        return { success: true };
      }),
  }),

  // ─── Admin ────────────────────────────────────────────────────────────────
  admin: router({
    // O painel consulta o servidor em vez de guardar uma senha no navegador
    access: publicProcedure.query(({ ctx }) => isAdmin(ctx)),

    listElectives: adminProcedure.query(async () => {
      const electiveList = await getElectivesForAdmin();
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
        if (data.maxStudents !== undefined) {
          const inscritos = await countEnrollmentsByElective(id);
          if (data.maxStudents < inscritos) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: `Já há ${inscritos} inscritos. O limite não pode ficar abaixo disso.`,
            });
          }
        }
        await updateElective(id, data);
        await broadcast();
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
          startDate: z.coerce.date(),
          endDate: z.coerce.date(),
        }).refine((p) => p.startDate < p.endDate, "O início deve ser antes do fim")
      )
      .mutation(async ({ input }) => {
        await createEnrollmentPeriod({
          year: input.year,
          startDate: input.startDate,
          endDate: input.endDate,
          isActive: true,
        });
        return { success: true };
      }),

    updatePeriod: adminProcedure
      .input(
        z.object({
          id: z.number().int(),
          startDate: z.coerce.date().optional(),
          endDate: z.coerce.date().optional(),
          isActive: z.boolean().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        const atual = (await getAllEnrollmentPeriods()).find((p) => p.id === id);
        if (!atual) throw new TRPCError({ code: "NOT_FOUND", message: "Período não encontrado" });
        if ((data.startDate ?? atual.startDate) >= (data.endDate ?? atual.endDate)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "O início deve ser antes do fim" });
        }
        await updateEnrollmentPeriod(id, data);
        return { success: true };
      }),
  }),

  // ─── Gestão de eletivas e alunos ───────────────────────────────────────────
  adminExtended: adminExtendedRouter,
});

export type AppRouter = typeof appRouter;


