import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "./_core/trpc";
import { adminProcedure } from "./session";
import { broadcast } from "./vacancies";
import {
  createElectiveExtended,
  deleteElective,
  getAuditLogs,
  getStudentEnrollment,
  logAuditAction,
  moveStudentToElective,
  removeStudentFromElective,
} from "./db-extended";
import { countEnrollmentsByElective, getAllClassrooms, getAllElectives, getAllStudents } from "./db";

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
        await broadcast();
        await logAuditAction("create_elective", ctx.admin, electiveId, "elective", input);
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
        await broadcast();
        await logAuditAction("delete_elective", ctx.admin, input.electiveId, "elective");
        return { success: true };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Erro ao deletar eletiva",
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
      const resultado = await moveStudentToElective(input.studentId, input.electiveId);
      if (resultado !== "moved") {
        throw new TRPCError({
          code: "CONFLICT",
          message: resultado === "full" ? "A eletiva escolhida está lotada" : "Eletiva indisponível",
        });
      }
      await broadcast();
      await logAuditAction("move_student", ctx.admin, input.studentId, "student", {
        electiveId: input.electiveId,
      });
      return { success: true };
    }),

  removeStudentFromElective: adminProcedure
    .input(z.object({ studentId: z.number().int() }))
    .mutation(async ({ input, ctx }) => {
      try {
        await removeStudentFromElective(input.studentId);
        await broadcast();
        await logAuditAction("remove_student", ctx.admin, input.studentId, "student");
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
