import { describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";

describe("admin", () => {
  it("recusa consultas e alterações sem uma sessão administrativa", async () => {
    const caller = appRouter.createCaller({
      user: null,
      req: { headers: {} } as TrpcContext["req"],
      res: {} as TrpcContext["res"],
    });

    await expect(caller.admin.fullReport()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.admin.listAllStudents()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.admin.updateElective({ id: 1, name: "Exemplo" }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
