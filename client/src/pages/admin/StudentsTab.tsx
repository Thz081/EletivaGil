import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { filtrarAlunos, type Situacao } from "@/lib/alunos";
import { trpc } from "@/lib/trpc";

const LIMITE = 100;
const campo = "h-10 w-full rounded-xl border border-input bg-white px-3 text-sm";

export default function StudentsTab() {
  const utils = trpc.useUtils();
  const { data: alunos = [], isLoading } = trpc.admin.listStudents.useQuery();
  const { data: eletivas = [] } = trpc.admin.listElectives.useQuery();
  const [busca, setBusca] = useState("");
  const [ano, setAno] = useState(0);
  const [situacao, setSituacao] = useState<Situacao>("sem");

  const opcoes = {
    onSuccess: async () => {
      toast.success("Inscrição atualizada!");
      await utils.admin.invalidate();
      await utils.adminExtended.invalidate();
    },
    onError: (e: { message: string }) => toast.error(e.message),
  };
  const mover = trpc.adminExtended.moveStudentToElective.useMutation(opcoes);
  const remover = trpc.adminExtended.removeStudentFromElective.useMutation(opcoes);

  if (isLoading) {
    return <p role="status" className="py-16 text-center text-gray-600"><Loader2 className="inline w-5 h-5 animate-spin mr-2" />Carregando alunos...</p>;
  }

  const filtrados = filtrarAlunos(alunos, { busca, ano, situacao });
  const semEletiva = alunos.filter(a => a.electiveId === null).length;

  const mudar = (aluno: (typeof alunos)[number], valor: string) => {
    if (valor) mover.mutate({ studentId: aluno.id, electiveId: Number(valor) });
    else if (confirm(`Retirar ${aluno.name} de ${aluno.electiveName}?`)) remover.mutate({ studentId: aluno.id });
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-bold text-lg text-gray-900">Alunos</h3>
        <p className="text-sm text-gray-600 mt-0.5">
          {semEletiva === 0 ? "Todos já escolheram uma eletiva." : `${semEletiva} de ${alunos.length} ainda sem eletiva.`}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="busca-aluno">Nome ou matrícula</Label>
          <Input id="busca-aluno" type="search" value={busca} onChange={e => setBusca(e.target.value)} className="h-10 rounded-xl bg-white" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filtro-ano">Ano</Label>
          <select id="filtro-ano" value={ano} onChange={e => setAno(Number(e.target.value))} className={campo}>
            <option value={0}>Todos</option>
            {[1, 2, 3].map(y => <option key={y} value={y}>{y}° ano</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="filtro-situacao">Situação</Label>
          <select id="filtro-situacao" value={situacao} onChange={e => setSituacao(e.target.value as Situacao)} className={campo}>
            <option value="sem">Sem eletiva</option>
            <option value="com">Com eletiva</option>
            <option value="todos">Todos</option>
          </select>
        </div>
      </div>

      <p role="status" className="text-sm text-gray-600">
        {filtrados.length === 0
          ? "Nenhum aluno encontrado."
          : filtrados.length > LIMITE
            ? `Mostrando ${LIMITE} de ${filtrados.length}. Use a busca para encontrar os demais.`
            : `${filtrados.length} ${filtrados.length === 1 ? "aluno" : "alunos"}`}
      </p>

      {filtrados.length > 0 && (
        <div className="border border-gray-100 rounded-2xl overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/80">
                <TableHead>Aluno</TableHead>
                <TableHead>Matrícula</TableHead>
                <TableHead>Turma</TableHead>
                <TableHead>Eletiva</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.slice(0, LIMITE).map(aluno => (
                <TableRow key={aluno.id}>
                  <TableCell className="font-medium">
                    {aluno.name}
                    {aluno.electiveId === null && <Badge variant="outline" className="ml-2">Sem eletiva</Badge>}
                  </TableCell>
                  <TableCell className="font-mono text-sm">{aluno.matricula}</TableCell>
                  <TableCell>{aluno.year}° {aluno.section} {aluno.track} · {aluno.classroomName}</TableCell>
                  <TableCell>
                    <select
                      aria-label={`Eletiva de ${aluno.name}`}
                      value={aluno.electiveId ?? ""}
                      disabled={mover.isPending || remover.isPending}
                      onChange={e => mudar(aluno, e.target.value)}
                      className={campo}
                    >
                      <option value="">Sem eletiva</option>
                      {eletivas
                        .filter(e => e.id === aluno.electiveId || (e.isActive && e.year === aluno.year && e.track === aluno.track))
                        .map(e => (
                          <option key={e.id} value={e.id} disabled={e.isFull && e.id !== aluno.electiveId}>
                            {e.name}{e.isFull && e.id !== aluno.electiveId ? " (lotada)" : ""}
                          </option>
                        ))}
                    </select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
