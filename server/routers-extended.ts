import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import {
  createElectiveExtended,
  deleteElective,
  getElectivesByYearAndTrack,
  getAllEnrollmentPeriods,
  getEnrollmentPeriodByYear,
  isEnrollmentPeriodActive,
  createEnrollmentPeriod,
  updateEnrollmentPeriod,
  moveStudentToElective,
  removeStudentFromElective,
  getStudentEnrollment,
  logAuditAction,
  getAuditLogs,
} from "./db-extended";
import {
  getAllElectives,
  getElectiveById,
  updateElective,
  getAllStudents,
  getAllClassrooms,
  getEnrollmentsWithStudentsByElective,
  countEnrollmentsByElective,
  getEnrollmentsByStudent,
} from "./db";

// ─── Admin-protected procedure (Manus admin only) ───────────────────────────
const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (ctx.user?.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito a administradores" });
  }
  return next({ ctx });
});

// ─── Extended Admin Router ───────────────────────────────────────────────────
export const adminExtendedRouter = router({
  // ─── Elective Management ─────────────────────────────────────────────────
  createElective: adminProcedure
    .input(
      z.object({
        name: z.string().min(1),
        teacherName: z.string().min(1),
        description: z.string().optional(),
        year: z.number().int().min(1).max(3),
        track: z.enum(["ADM", "DS"]),
        maxStudents: z.number().int().min(1).max(100),
      })
    )
    .mutation(async ({ input, ctx }) => {
      try {
        const electiveId = await createElectiveExtended({
          ...input,
          isActive: true,
        });
        await logAuditAction("create_elective", ctx.user?.id, electiveId, "elective", input);
        return { success: true, electiveId };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao criar eletiva",
        });
      }
    }),

  deleteElective: adminProcedure
    .input(z.object({ electiveId: z.number().int() }))
    .mutation(async ({ input, ctx }) => {
      try {
        await deleteElective(input.electiveId);
        await logAuditAction("delete_elective", ctx.user?.id, input.electiveId, "elective");
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao deletar eletiva",
        });
      }
    }),

  updateElectiveExtended: adminProcedure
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
    .mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      try {
        await updateElective(id, data);
        await logAuditAction("update_elective", ctx.user?.id, id, "elective", data);
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao atualizar eletiva",
        });
      }
    }),

  // ─── Enrollment Period Management ────────────────────────────────────────
  getEnrollmentPeriods: adminProcedure.query(getAllEnrollmentPeriods),

  createEnrollmentPeriod: adminProcedure
    .input(
      z.object({
        year: z.number().int().min(1).max(3),
        startDate: z.date(),
        endDate: z.date(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (input.endDate <= input.startDate) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Data de término deve ser posterior à data de início",
        });
      }
      try {
        await createEnrollmentPeriod({
          ...input,
          isActive: true,
        });
        await logAuditAction(
          "create_enrollment_period",
          ctx.user?.id,
          undefined,
          "enrollment_period",
          input
        );
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao criar período de inscrição",
        });
      }
    }),

  updateEnrollmentPeriod: adminProcedure
    .input(
      z.object({
        id: z.number().int(),
        startDate: z.date().optional(),
        endDate: z.date().optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { id, ...data } = input;
      if (data.startDate && data.endDate && data.endDate <= data.startDate) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Data de término deve ser posterior à data de início",
        });
      }
      try {
        await updateEnrollmentPeriod(id, data);
        await logAuditAction("update_enrollment_period", ctx.user?.id, id, "enrollment_period", data);
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao atualizar período de inscrição",
        });
      }
    }),

  // ─── Student Management ──────────────────────────────────────────────────
  moveStudentToElective: adminProcedure
    .input(
      z.object({
        studentId: z.number().int(),
        electiveId: z.number().int(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      try {
        await moveStudentToElective(input.studentId, input.electiveId);
        await logAuditAction("move_student", ctx.user?.id, input.studentId, "student", {
          electiveId: input.electiveId,
        });
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao mover aluno",
        });
      }
    }),

  removeStudentFromElective: adminProcedure
    .input(z.object({ studentId: z.number().int() }))
    .mutation(async ({ input, ctx }) => {
      try {
        await removeStudentFromElective(input.studentId);
        await logAuditAction("remove_student", ctx.user?.id, input.studentId, "student");
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao remover aluno",
        });
      }
    }),

  getStudentEnrollment: adminProcedure
    .input(z.object({ studentId: z.number().int() }))
    .query(async ({ input }) => {
      return getStudentEnrollment(input.studentId);
    }),

  // ─── Audit Logs ──────────────────────────────────────────────────────────
  getAuditLogs: adminProcedure.query(() => getAuditLogs(100)),

  // ─── Dashboard Stats ─────────────────────────────────────────────────────
  getDashboardStats: adminProcedure.query(async () => {
    const allElectives = await getAllElectives();
    const allStudents = await getAllStudents();
    const allClassrooms = await getAllClassrooms();

    const stats: Record<number, Record<string, any>> = {};
    for (const year of [1, 2, 3]) {
      const yearElectives = allElectives.filter((e) => e.year === year);
      const yearStudents = allStudents.filter((s) => {
        const classroom = allClassrooms.find((c) => c.id === s.classroomId);
        return classroom?.year === year;
      });

      let totalEnrolled = 0;
      for (const elective of yearElectives) {
        const count = await countEnrollmentsByElective(elective.id);
        totalEnrolled += count;
      }

      stats[year] = {
        totalElectives: yearElectives.length,
        totalStudents: yearStudents.length,
        totalEnrolled,
        totalCapacity: yearElectives.reduce((sum, e) => sum + e.maxStudents, 0),
      };
    }

    return stats;
  }),
});

export type AdminExtendedRouter = typeof adminExtendedRouter;
