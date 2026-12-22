import { trpc } from "@/lib/trpc";

const ACOES: Record<string, string> = {
  create_elective: "criou a eletiva",
  update_elective: "alterou a eletiva",
  delete_elective: "excluiu a eletiva",
  move_student: "inscreveu",
  remove_student: "retirou da eletiva",
  create_period: "criou um período de inscrição",
  update_period: "alterou um período de inscrição",
};

export default function HistoryTab() {
  const { data: registros = [], isLoading } = trpc.adminExtended.getAuditLogs.useQuery();
  if (isLoading) return <p role="status" className="py-16 text-center text-gray-600">Carregando histórico...</p>;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="font-bold text-lg text-gray-900">Histórico</h3>
        <p className="text-sm text-gray-600 mt-0.5">Últimas 100 mudanças feitas pela administração.</p>
      </div>
      {registros.length === 0 ? (
        <p className="py-10 text-center text-gray-600">Nenhuma mudança registrada.</p>
      ) : (
        <ol className="divide-y divide-gray-100">
          {registros.map(r => (
            <li key={r.id} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1 text-sm">
              <span className="text-gray-800">
                <strong>{r.admin}</strong> {ACOES[r.action] ?? r.action}
                {r.student && <> <strong>{r.student}</strong></>}
                {r.elective && <>{r.student ? " em " : " "}<strong>{r.elective}</strong></>}
              </span>
              <time dateTime={new Date(r.createdAt).toISOString()} className="text-gray-600">
                {new Date(r.createdAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
