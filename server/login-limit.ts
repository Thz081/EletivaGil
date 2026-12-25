const JANELA_MS = 15 * 60 * 1000;
const MAX_FALHAS = 8;

const falhas = new Map<string, { total: number; expiraEm: number }>();

/** Minutos até uma nova tentativa, ou 0 quando o acesso está liberado. */
export function minutosDeEspera(matricula: string, agora = Date.now()): number {
  const registro = falhas.get(matricula);
  if (!registro || registro.expiraEm <= agora || registro.total < MAX_FALHAS) return 0;
  return Math.ceil((registro.expiraEm - agora) / 60_000);
}

export function registrarFalha(matricula: string, agora = Date.now()): void {
  // Descarta registros vencidos para a memória não crescer sem limite
  if (falhas.size > 5_000) {
    falhas.forEach((registro, chave) => {
      if (registro.expiraEm <= agora) falhas.delete(chave);
    });
  }

  const atual = falhas.get(matricula);
  if (!atual || atual.expiraEm <= agora) {
    falhas.set(matricula, { total: 1, expiraEm: agora + JANELA_MS });
  } else {
    atual.total += 1;
  }
}

export function limparFalhas(matricula: string): void {
  falhas.delete(matricula);
}
