import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "./_core/trpc";
import { getElectiveById } from "./db";
import { adminProcedure } from "./session";
import { broadcast } from "./vacancies";
import {
  createElectiveExtended,
  deleteElective,
  getAuditLogs,
  logAuditAction,
  moveStudentToElective,
  removeStudentFromElective,
} from "./db-extended";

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
      const eletiva = await getElectiveById(input.electiveId);
      if (!eletiva) throw new TRPCError({ code: "NOT_FOUND", message: "Eletiva não encontrada" });
      if ((await deleteElective(input.electiveId)) === "has_students") {
        throw new TRPCError({ code: "CONFLICT", message: "Troque os alunos de eletiva antes de excluir, ou desative-a" });
      }
      await broadcast();
      await logAuditAction("delete_elective", ctx.admin, input.electiveId, "elective", { name: eletiva.name });
      return { success: true };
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

  // ─── Audit Logs ──────────────────────────────────────────────────────────
  getAuditLogs: adminProcedure.query(() => getAuditLogs(100)),

});

export type AdminExtendedRouter = typeof adminExtendedRouter;
