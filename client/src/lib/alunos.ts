export type Situacao = "todos" | "sem" | "com";

interface AlunoFiltravel {
  name: string;
  matricula: string;
  year: number;
  electiveId: number | null;
}

/** Ignora acentos e maiúsculas, para "jose" encontrar "José". */
const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function filtrarAlunos<T extends AlunoFiltravel>(
  alunos: T[],
  filtro: { busca: string; ano: number; situacao: Situacao }
): T[] {
  const busca = normalizar(filtro.busca);
  return alunos.filter(aluno => {
    if (filtro.ano && aluno.year !== filtro.ano) return false;
    if (filtro.situacao === "sem" && aluno.electiveId !== null) return false;
    if (filtro.situacao === "com" && aluno.electiveId === null) return false;
    return !busca || normalizar(aluno.name).includes(busca) || normalizar(aluno.matricula).includes(busca);
  });
}
