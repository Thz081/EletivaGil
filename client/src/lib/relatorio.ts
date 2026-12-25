/** Escapa nomes vindos do cadastro antes de montar o relatório em HTML. */
export function escaparHtml(texto: string | null | undefined): string {
  const entidades: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return (texto ?? "").replace(/[&<>"']/g, c => entidades[c]);
}

/** Cria um nome de aba aceito pelo Excel: até 31 caracteres, sem símbolos proibidos e sem repetição. */
export function nomeDeAba(nome: string, usados: Set<string>): string {
  const base = nome.replace(/[:\\/?*[\]]/g, " ").trim().slice(0, 31) || "Eletiva";
  let aba = base;
  for (let n = 2; usados.has(aba.toLowerCase()); n++) {
    const sufixo = ` (${n})`;
    aba = base.slice(0, 31 - sufixo.length) + sufixo;
  }
  usados.add(aba.toLowerCase());
  return aba;
}
