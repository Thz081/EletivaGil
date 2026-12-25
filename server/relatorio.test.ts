import { expect, it } from "vitest";
import { escaparHtml, nomeDeAba } from "../client/src/lib/relatorio";

it("escapa marcação nos nomes do relatório", () => {
  expect(escaparHtml('<b>Ana & "Bia"</b>')).toBe("&lt;b&gt;Ana &amp; &quot;Bia&quot;&lt;/b&gt;");
  expect(escaparHtml(null)).toBe("");
});

it("gera abas únicas e aceitas pelo Excel", () => {
  const usados = new Set<string>();
  const longo = "Introdução à Programação de Jogos Digitais";
  const abas = [longo, `${longo} II`, "Som/Imagem: prática", "?"].map(nome => nomeDeAba(nome, usados));
  expect(new Set(abas).size).toBe(4);
  for (const aba of abas) {
    expect(aba.length).toBeLessThanOrEqual(31);
    expect(aba).not.toMatch(/[:\\/?*[\]]/);
  }
});
