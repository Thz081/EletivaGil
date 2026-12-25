import { expect, it } from "vitest";
import { limparFalhas, minutosDeEspera, registrarFalha } from "./login-limit";

it("bloqueia a matrícula após oito falhas e libera depois de quinze minutos", () => {
  const agora = 1_000_000;
  for (let i = 0; i < 7; i++) registrarFalha("A1", agora);
  expect(minutosDeEspera("A1", agora)).toBe(0);

  registrarFalha("A1", agora);
  expect(minutosDeEspera("A1", agora)).toBe(15);
  expect(minutosDeEspera("B2", agora)).toBe(0);
  expect(minutosDeEspera("A1", agora + 15 * 60_000)).toBe(0);
});

it("zera a contagem após um acesso correto", () => {
  for (let i = 0; i < 8; i++) registrarFalha("C3");
  limparFalhas("C3");
  expect(minutosDeEspera("C3")).toBe(0);
});
