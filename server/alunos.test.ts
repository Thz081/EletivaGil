import { expect, it } from "vitest";
import { filtrarAlunos } from "../client/src/lib/alunos";

const alunos = [
  { name: "José Fictício", matricula: "A10", year: 1, electiveId: null },
  { name: "Ana Fictícia", matricula: "B20", year: 2, electiveId: 7 },
  { name: "Bia Fictícia", matricula: "C30", year: 2, electiveId: null },
];
const nomes = (filtro: Partial<Parameters<typeof filtrarAlunos>[1]>) =>
  filtrarAlunos(alunos, { busca: "", ano: 0, situacao: "todos", ...filtro }).map(a => a.matricula);

it("encontra por nome sem acento ou por matrícula", () => {
  expect(nomes({ busca: " jose " })).toEqual(["A10"]);
  expect(nomes({ busca: "b2" })).toEqual(["B20"]);
});

it("combina ano e situação da inscrição", () => {
  expect(nomes({ ano: 2, situacao: "sem" })).toEqual(["C30"]);
  expect(nomes({ situacao: "com" })).toEqual(["B20"]);
});
