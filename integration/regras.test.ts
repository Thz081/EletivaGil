import { nanoid } from "nanoid";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { classrooms, electives, enrollmentPeriods, students } from "../drizzle/schema";
import type { TrpcContext } from "../server/_core/context";
import { createStudentSession, getDb, getEnrollmentsByStudent } from "../server/db";
import { appRouter } from "../server/routers";

vi.mock("../server/vacancies", () => ({ broadcast: vi.fn() }));

if (!process.env.DATABASE_URL?.match(/^mysql:\/\/[^@]+@(localhost|127\.0\.0\.1)(:\d+)?\/app_test(\?|$)/)) {
  throw new Error("Use um MySQL local descartável com o banco app_test");
}

const hora = 60 * 60 * 1000;
type Banco = NonNullable<Awaited<ReturnType<typeof getDb>>>;
let db: Banco;
let turma: number;
let eletivaDS: number;
let eletivaCheia: number;
let eletivaADM: number;
let periodo: number;

const visitante = () =>
  appRouter.createCaller({
    user: null,
    req: { headers: {}, protocol: "http" } as TrpcContext["req"],
    res: { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  });

async function novoAluno(isAdmin = false) {
  const matricula = nanoid(10).toUpperCase();
  const [{ id }] = await db.insert(students).values({
    matricula, name: "Pessoa Fictícia", birthDate: new Date("2008-05-10T12:00:00Z"), classroomId: turma, isAdmin,
  }).$returningId();
  const token = nanoid(48);
  await createStudentSession(id, token, new Date(Date.now() + hora));
  const caller = appRouter.createCaller({
    user: null,
    req: { headers: { cookie: `student_session=${token}` } } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  });
  return { id, matricula, caller };
}

beforeAll(async () => {
  const conexao = await getDb();
  if (!conexao) throw new Error("MySQL indisponível");
  db = conexao;
  [{ id: turma }] = await db.insert(classrooms).values({
    number: 7, year: 2, track: "DS", section: "A", name: "Teste", color: "Azul", colorHex: "#0000ff",
  }).$returningId();
  const base = { teacherName: "Docente", year: 2, maxStudents: 5 };
  const ids = await db.insert(electives).values([
    { ...base, name: "Robótica", track: "DS" as const },
    { ...base, name: "Fotografia", track: "DS" as const, maxStudents: 1 },
    { ...base, name: "Finanças", track: "ADM" as const },
  ]).$returningId();
  [eletivaDS, eletivaCheia, eletivaADM] = ids.map(({ id }) => id);
  await db.delete(enrollmentPeriods);
  [{ id: periodo }] = await db.insert(enrollmentPeriods).values({
    year: 2, startDate: new Date(Date.now() - hora), endDate: new Date(Date.now() + hora),
  }).$returningId();
});

describe("inscrição do aluno", () => {
  it("mostra somente eletivas do próprio curso", async () => {
    const { caller } = await novoAluno();
    const ids = (await caller.electives.available()).map(e => e.id);
    expect(ids).toContain(eletivaDS);
    expect(ids).not.toContain(eletivaADM);
  });

  it("aceita um só de vários cliques simultâneos", async () => {
    const { id, caller } = await novoAluno();
    const cliques = await Promise.allSettled(
      Array.from({ length: 4 }, () => caller.enrollment.enroll({ electiveId: eletivaDS }))
    );
    expect(cliques.filter(c => c.status === "fulfilled")).toHaveLength(1);
    for (const c of cliques) {
      if (c.status === "rejected") expect(["CONFLICT", "FORBIDDEN"]).toContain(c.reason.code);
    }
    expect(await getEnrollmentsByStudent(id)).toHaveLength(1);
  });

  it("cancela durante o período e recusa depois que ele termina", async () => {
    const { id, caller } = await novoAluno();
    const { caller: admin } = await novoAluno(true);
    await caller.enrollment.enroll({ electiveId: eletivaDS });
    await caller.enrollment.unenroll({ electiveId: eletivaDS });
    expect(await getEnrollmentsByStudent(id)).toHaveLength(0);

    await caller.enrollment.enroll({ electiveId: eletivaDS });
    await admin.admin.updatePeriod({ id: periodo, isActive: false });
    await expect(caller.enrollment.unenroll({ electiveId: eletivaDS })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await admin.admin.updatePeriod({ id: periodo, isActive: true });
    expect(await getEnrollmentsByStudent(id)).toHaveLength(1);
  });
});

describe("administração", () => {
  it("reconhece o administrador e recusa o aluno comum", async () => {
    const aluno = await novoAluno();
    const admin = await novoAluno(true);
    expect(await visitante().admin.access()).toBe(false);
    expect(await aluno.caller.admin.access()).toBe(false);
    expect(await admin.caller.admin.access()).toBe(true);
    await expect(aluno.caller.adminExtended.getAuditLogs()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("mantém a eletiva atual quando o destino está lotado", async () => {
    const { caller: admin } = await novoAluno(true);
    const ocupante = await novoAluno();
    const aluno = await novoAluno();
    await admin.adminExtended.moveStudentToElective({ studentId: ocupante.id, electiveId: eletivaCheia });
    await admin.adminExtended.moveStudentToElective({ studentId: aluno.id, electiveId: eletivaDS });
    await expect(
      admin.adminExtended.moveStudentToElective({ studentId: aluno.id, electiveId: eletivaCheia })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await getEnrollmentsByStudent(aluno.id)).toMatchObject([{ electiveId: eletivaDS }]);
  });

  it("reativa uma eletiva e recusa menos vagas que inscritos", async () => {
    const { caller: admin } = await novoAluno(true);
    await admin.admin.updateElective({ id: eletivaADM, isActive: false });
    expect((await admin.admin.listElectives()).find(e => e.id === eletivaADM)?.isActive).toBe(false);
    await admin.admin.updateElective({ id: eletivaADM, isActive: true });

    const total = (await admin.admin.listElectives()).find(e => e.id === eletivaDS)?.enrolledCount ?? 0;
    expect(total).toBeGreaterThan(1);
    await expect(admin.admin.updateElective({ id: eletivaDS, maxStudents: total - 1 }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("mantém o limite ao reduzir vagas e inscrever ao mesmo tempo", async () => {
    const { caller: admin } = await novoAluno(true);
    const primeiro = await novoAluno();
    const segundo = await novoAluno();
    const { electiveId } = await admin.adminExtended.createElective({
      name: "Cinema", teacherName: "Docente", year: 2, track: "DS", maxStudents: 2,
    });
    await admin.adminExtended.moveStudentToElective({ studentId: primeiro.id, electiveId });
    const resultados = await Promise.allSettled([
      admin.adminExtended.moveStudentToElective({ studentId: segundo.id, electiveId }),
      admin.admin.updateElective({ id: electiveId, maxStudents: 1 }),
    ]);
    expect(resultados.filter(r => r.status === "fulfilled")).toHaveLength(1);
    for (const r of resultados) {
      if (r.status === "rejected") expect(["CONFLICT", "BAD_REQUEST"]).toContain(r.reason.code);
    }
    const turma = (await admin.admin.listElectives()).find(e => e.id === electiveId)!;
    expect(turma.enrolledCount).toBe(turma.maxStudents);
  });

  it("recusa período sobreposto ao que está ativo", async () => {
    const { caller: admin } = await novoAluno(true);
    const datas = { startDate: new Date(), endDate: new Date(Date.now() + 5 * hora) };
    await expect(admin.admin.createPeriod({ year: 2, ...datas })).rejects.toMatchObject({ code: "CONFLICT" });
    await admin.admin.createPeriod({ year: 3, ...datas });
  });

  it("não exclui eletiva com alunos inscritos", async () => {
    const { caller: admin } = await novoAluno(true);
    const aluno = await novoAluno();
    const { electiveId } = await admin.adminExtended.createElective({
      name: "Teatro", teacherName: "Docente", year: 2, track: "DS", maxStudents: 5,
    });
    await admin.adminExtended.moveStudentToElective({ studentId: aluno.id, electiveId });
    await expect(admin.adminExtended.deleteElective({ electiveId })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await getEnrollmentsByStudent(aluno.id)).toHaveLength(1);

    await admin.adminExtended.removeStudentFromElective({ studentId: aluno.id });
    await admin.adminExtended.deleteElective({ electiveId });
    expect((await admin.admin.listElectives()).some(e => e.id === electiveId)).toBe(false);
  });

  it("lista quem falta se inscrever e registra a mudança com nomes", async () => {
    const { caller: admin } = await novoAluno(true);
    const aluno = await novoAluno();
    const situacao = async () => (await admin.admin.listStudents()).find(a => a.id === aluno.id);
    expect(await situacao()).toMatchObject({ electiveId: null, year: 2 });
    expect(await situacao()).not.toHaveProperty("birthDate");

    await admin.adminExtended.moveStudentToElective({ studentId: aluno.id, electiveId: eletivaDS });
    expect(await situacao()).toMatchObject({ electiveName: "Robótica" });
    expect((await admin.adminExtended.getAuditLogs())[0]).toMatchObject({
      action: "move_student", student: "Pessoa Fictícia", elective: "Robótica", admin: "Pessoa Fictícia",
    });
  });

  it("recusa período que termina antes de começar", async () => {
    const { caller: admin } = await novoAluno(true);
    await expect(admin.admin.updatePeriod({ id: periodo, endDate: new Date(0) }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("entrada", () => {
  it("não diferencia matrícula inexistente de data errada", async () => {
    const { matricula } = await novoAluno();
    const erro = (m: string) =>
      visitante().studentAuth.login({ matricula: m, birthDate: "2000-01-01" }).catch(e => e.message);
    expect(await erro(matricula)).toBe(await erro("NAOEXISTE"));
  });

  it("aceita os dados corretos sem devolver a data de nascimento", async () => {
    const { matricula } = await novoAluno();
    const resposta = await visitante().studentAuth.login({ matricula, birthDate: "2008-05-10" });
    expect(resposta.success).toBe(true);
    expect(JSON.stringify(resposta)).not.toContain("2008");
  });
});

it("aceita somente um período quando duas criações coincidem", async () => {
  const { caller } = await novoAluno(true);
  const dados = { year: 1, startDate: new Date(), endDate: new Date(Date.now() + hora) };
  const tentativas = await Promise.allSettled([
    caller.admin.createPeriod(dados),
    caller.admin.createPeriod(dados),
  ]);
  expect(tentativas.filter(t => t.status === "fulfilled")).toHaveLength(1);
  expect(tentativas.find(t => t.status === "rejected")).toMatchObject({ reason: { code: "CONFLICT" } });
});
