import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
import { publicProcedure } from "./_core/trpc";
import { getStudentById, getStudentSessionByToken } from "./db";

export const STUDENT_COOKIE = "student_session";

export function getStudentToken(req: TrpcContext["req"]): string | undefined {
  for (const part of (req.headers?.cookie ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === STUDENT_COOKIE) return rest.join("=").trim() || undefined;
  }
  return undefined;
}

/** Devolve o aluno da sessão válida ou null. */
export async function getSessionStudent(req: TrpcContext["req"]) {
  const token = getStudentToken(req);
  if (!token) return null;

  const session = await getStudentSessionByToken(token);
  if (!session || session.expiresAt <= new Date()) return null;
  return (await getStudentById(session.studentId)) ?? null;
}

export async function isAdmin(ctx: TrpcContext): Promise<boolean> {
  if (ctx.user?.role === "admin") return true;
  return (await getSessionStudent(ctx.req))?.isAdmin ?? false;
}

export const studentProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const student = await getSessionStudent(ctx.req);
  if (!student) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Entre novamente para continuar" });
  }
  return next({ ctx: { ...ctx, student } });
});

export const adminProcedure = publicProcedure.use(async ({ ctx, next }) => {
  if (!(await isAdmin(ctx))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Acesso restrito a administradores" });
  }
  return next();
});
