import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  GraduationCap, Edit2, Users, BookOpen, ChevronRight, FileSpreadsheet,
  FileText, ArrowLeft, Loader2, School, Calendar, Plus, ToggleLeft,
  ToggleRight, Clock, CheckCircle2, XCircle, AlertCircle, ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import * as XLSX from "xlsx";
import HistoryTab from "@/pages/admin/HistoryTab";
import StudentsTab from "@/pages/admin/StudentsTab";
import { escaparHtml, nomeDeAba } from "@/lib/relatorio";

/* ─── PE Brand ─────────────────────────────────────────────────────────────── */
const PE = {
  blue: "#003087",
  yellow: "#F5C518",
  red: "#C8102E",
  stripe: "linear-gradient(90deg, #003087 0% 65%, #F5C518 65% 80%, #C8102E 80% 100%)",
};

function PEStripe({ h = "5px" }: { h?: string }) {
  return <div style={{ height: h, background: PE.stripe, flexShrink: 0 }} />;
}

function GovBar() {
  return (
    <div style={{ background: PE.blue }} className="w-full">
      <div className="container mx-auto px-4 h-10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/images/governo.png" alt="Governo PE" className="h-7 w-auto object-contain"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          <span className="text-white text-xs font-semibold tracking-wide hidden sm:block">
            Governo do Estado de Pernambuco
          </span>
          <span className="text-white text-xs font-semibold sm:hidden">Gov. Pernambuco</span>
        </div>
        <div className="flex items-center gap-2">
          <img src="/images/bandeira.png" alt="Bandeira PE" className="h-6 w-auto object-contain rounded shadow-sm"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
        </div>
      </div>
    </div>
  );
}

/* ─── Types ─────────────────────────────────────────────────────────────────── */
interface ElectiveWithCount {
  id: number; name: string; teacherName: string; description?: string | null;
  year: number; track: "ADM" | "DS"; maxStudents: number; enrolledCount: number; isFull: boolean; isActive: boolean;
}
interface EnrollmentPeriod {
  id: number; year: number; startDate: string | Date; endDate: string | Date; isActive: boolean;
}

/* ─── Period Helpers ─────────────────────────────────────────────────────────── */
function getPeriodStatus(p: EnrollmentPeriod) {
  const now = new Date(), s = new Date(p.startDate), e = new Date(p.endDate);
  if (!p.isActive) return { label: "Inativo", color: "#6b7280", bg: "#f3f4f6", icon: <XCircle className="w-3.5 h-3.5" /> };
  if (now < s)    return { label: "Aguardando", color: "#92400e", bg: "#fffbeb", icon: <Clock className="w-3.5 h-3.5" /> };
  if (now > e)    return { label: "Encerrado",  color: "#991b1b", bg: "#fef2f2", icon: <XCircle className="w-3.5 h-3.5" /> };
  return { label: "Aberto", color: "#065f46", bg: "#f0fdf4", icon: <CheckCircle2 className="w-3.5 h-3.5" /> };
}

function fmtDate(d: string | Date) {
  return new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/* ─── Period Card ────────────────────────────────────────────────────────────── */
function PeriodCard({ period, onToggle, onEdit }: { period: EnrollmentPeriod; onToggle: () => void; onEdit: () => void }) {
  const st = getPeriodStatus(period);
  const yearLabel = `${period.year}° Ano`;
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className="text-white text-xs font-bold px-3 py-1 rounded-full" style={{ background: PE.blue }}>{yearLabel}</span>
            <span className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full" style={{ color: st.color, background: st.bg }}>
              {st.icon}{st.label}
            </span>
          </div>
          <div className="space-y-1.5 text-sm text-gray-600">
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
              <span><span className="font-medium text-gray-700">Início:</span> {fmtDate(period.startDate)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
              <span><span className="font-medium text-gray-700">Fim:</span> {fmtDate(period.endDate)}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 flex-shrink-0">
          <Button size="sm" variant="outline" className="h-8 text-xs rounded-lg" onClick={onEdit}>
            <Edit2 className="w-3 h-3 mr-1" />Editar
          </Button>
          <Button size="sm" variant={period.isActive ? "destructive" : "outline"} className="h-8 text-xs rounded-lg" onClick={onToggle}>
            {period.isActive ? <><ToggleLeft className="w-3 h-3 mr-1" />Desativar</> : <><ToggleRight className="w-3 h-3 mr-1" />Ativar</>}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ─── Period Form Dialog ─────────────────────────────────────────────────────── */
function PeriodFormDialog({ open, onClose, onSaved, existing }: { open: boolean; onClose: () => void; onSaved: () => void; existing?: EnrollmentPeriod }) {
  const isEdit = !!existing;
  const toLocal = (d?: string | Date) => {
    if (!d) return "";
    const dt = new Date(d), p = (n: number) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}T${p(dt.getHours())}:${p(dt.getMinutes())}`;
  };
  const [year, setYear] = useState(existing?.year ?? 1);
  const [startDate, setStartDate] = useState(toLocal(existing?.startDate));
  const [endDate, setEndDate] = useState(toLocal(existing?.endDate));

  const createM = trpc.admin.createPeriod.useMutation({ onSuccess: () => { toast.success("Período criado!"); onSaved(); onClose(); }, onError: (e) => toast.error(e.message) });
  const updateM = trpc.admin.updatePeriod.useMutation({ onSuccess: () => { toast.success("Período atualizado!"); onSaved(); onClose(); }, onError: (e) => toast.error(e.message) });

  const handleSubmit = () => {
    if (!startDate || !endDate) { toast.error("Preencha as datas"); return; }
    if (new Date(startDate) >= new Date(endDate)) { toast.error("Início deve ser antes do fim"); return; }
    const s = new Date(startDate).toISOString(), e = new Date(endDate).toISOString();
    isEdit && existing ? updateM.mutate({ id: existing.id, startDate: s, endDate: e }) : createM.mutate({ year, startDate: s, endDate: e });
  };

  const pending = createM.isPending || updateM.isPending;
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-bold">
            <Calendar className="w-4 h-4" style={{ color: PE.blue }} />
            {isEdit ? "Editar Período" : "Novo Período de Inscrição"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {!isEdit && (
            <div className="space-y-2">
              <Label className="text-sm font-semibold">Ano</Label>
              <div className="flex gap-2">
                {[1,2,3].map(y => (
                  <button key={y} type="button" aria-pressed={year === y} onClick={() => setYear(y)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all"
                    style={year === y ? { background: PE.blue, color: "white", borderColor: PE.blue } : { background: "transparent", color: "#6b7280", borderColor: "#e5e7eb" }}>
                    {y}° Ano
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="periodo-inicio" className="text-sm font-semibold">Início</Label>
            <Input id="periodo-inicio" type="datetime-local" value={startDate} onChange={e => setStartDate(e.target.value)} className="rounded-xl h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="periodo-fim" className="text-sm font-semibold">Fim</Label>
            <Input id="periodo-fim" type="datetime-local" value={endDate} onChange={e => setEndDate(e.target.value)} className="rounded-xl h-11" />
          </div>
          {startDate && endDate && new Date(startDate) >= new Date(endDate) && (
            <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 p-3 rounded-xl">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />A data de início deve ser anterior à de fim.
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={onClose}>Cancelar</Button>
          <Button className="rounded-xl border-0 text-white" style={{ background: PE.blue }} onClick={handleSubmit} disabled={pending}>
            {pending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            {isEdit ? "Salvar" : "Criar Período"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Periods Tab ────────────────────────────────────────────────────────────── */
function PeriodsTab() {
  const { data: periods = [], isLoading, refetch } = trpc.admin.getPeriods.useQuery();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EnrollmentPeriod | null>(null);
  const toggleM = trpc.admin.updatePeriod.useMutation({ onSuccess: () => { toast.success("Atualizado!"); refetch(); }, onError: e => toast.error(e.message) });

  if (isLoading) return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin" style={{ color: PE.blue }} /></div>;

  const byYear: Record<number, EnrollmentPeriod[]> = { 1: [], 2: [], 3: [] };
  for (const p of periods as EnrollmentPeriod[]) byYear[p.year]?.push(p);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold text-lg text-gray-900">Períodos de Inscrição</h3>
          <p className="text-sm text-gray-600 mt-0.5">Gerencie quando cada ano pode se inscrever</p>
        </div>
        <Button className="rounded-xl border-0 text-white font-semibold" style={{ background: PE.blue }} onClick={() => setShowForm(true)}>
          <Plus className="w-4 h-4 mr-1.5" />Novo Período
        </Button>
      </div>

      {periods.length === 0 ? (
        <div className="text-center py-14 border-2 border-dashed border-gray-200 rounded-2xl">
          <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" />
          <p className="font-bold text-gray-700">Nenhum período cadastrado</p>
          <p className="text-sm text-gray-600 mt-1 mb-5">Sem período ativo os alunos não conseguem se inscrever</p>
          <Button className="rounded-xl border-0 text-white" style={{ background: PE.blue }} onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4 mr-2" />Criar primeiro período
          </Button>
        </div>
      ) : (
        [1,2,3].map(year => (
          <div key={year}>
            <h4 className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: PE.blue }}>{year}° Ano</h4>
            {byYear[year].length === 0
              ? <div className="border-2 border-dashed border-gray-100 rounded-xl p-4 text-center text-xs text-gray-600">Sem períodos para o {year}° ano</div>
              : <div className="space-y-3">{byYear[year].map(p => <PeriodCard key={p.id} period={p} onToggle={() => toggleM.mutate({ id: p.id, isActive: !p.isActive })} onEdit={() => setEditing(p)} />)}</div>
            }
          </div>
        ))
      )}

      {showForm && <PeriodFormDialog open onClose={() => setShowForm(false)} onSaved={refetch} />}
      {editing && <PeriodFormDialog open onClose={() => setEditing(null)} onSaved={refetch} existing={editing} />}
    </div>
  );
}

/* ─── Edit Elective Dialog ───────────────────────────────────────────────────── */
function EditElectiveDialog({ elective, open, onClose, onSaved }: { elective: ElectiveWithCount; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(elective.name);
  const [teacherName, setTeacherName] = useState(elective.teacherName);
  const [description, setDescription] = useState(elective.description ?? "");
  const [maxStudents, setMaxStudents] = useState(elective.maxStudents);
  const updateM = trpc.admin.updateElective.useMutation({ onSuccess: () => { toast.success("Eletiva atualizada!"); onSaved(); onClose(); }, onError: e => toast.error(e.message) });
  const deleteM = trpc.adminExtended.deleteElective.useMutation({ onSuccess: () => { toast.success("Eletiva excluída!"); onSaved(); onClose(); }, onError: e => toast.error(e.message) });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-bold">
            <Edit2 className="w-4 h-4" style={{ color: PE.blue }} />Editar Eletiva
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {[
            { label: "Nome da Eletiva", value: name, set: setName },
            { label: "Professor(a)", value: teacherName, set: setTeacherName },
            { label: "Descrição", value: description, set: setDescription },
          ].map(({ label, value, set }) => (
            <div key={label} className="space-y-1.5">
              <Label htmlFor={`editar-${label}`} className="text-sm font-semibold">{label}</Label>
              <Input id={`editar-${label}`} value={value} onChange={e => set(e.target.value)} className="rounded-xl h-11" />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label htmlFor="editar-vagas" className="text-sm font-semibold">Vagas máximas</Label>
            <Input id="editar-vagas" type="number" min={1} max={100} value={maxStudents} onChange={e => setMaxStudents(Number(e.target.value))} className="rounded-xl h-11" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="rounded-xl" onClick={onClose}>Cancelar</Button>
          {elective.enrolledCount === 0 && (
            <Button variant="ghost" className="rounded-xl text-red-700 hover:text-red-800 sm:mr-auto" disabled={deleteM.isPending}
              onClick={() => { if (confirm(`Excluir a eletiva ${elective.name}?`)) deleteM.mutate({ electiveId: elective.id }); }}>
              Excluir
            </Button>
          )}
          <Button className="rounded-xl border-0 text-white" style={{ background: PE.blue }}
            onClick={() => updateM.mutate({ id: elective.id, name, teacherName, description, maxStudents })} disabled={updateM.isPending}>
            {updateM.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Create Elective Dialog ─────────────────────────────────────────────────── */
function CreateElectiveDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", teacherName: "", description: "", year: 1, track: "ADM" as "ADM" | "DS", maxStudents: 45 });
  const createM = trpc.adminExtended.createElective.useMutation({
    onSuccess: () => { toast.success("Eletiva criada!"); onSaved(); onClose(); },
    onError: e => toast.error(e.message),
  });
  const campo = "w-full h-11 rounded-xl border border-input bg-transparent px-3 text-sm";

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-bold">
            <Plus className="w-4 h-4" style={{ color: PE.blue }} />Nova Eletiva
          </DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); createM.mutate(form); }}>
          <div className="space-y-1.5">
            <Label htmlFor="nova-nome">Nome da eletiva</Label>
            <Input id="nova-nome" required maxLength={128} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="rounded-xl h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nova-professor">Professor(a)</Label>
            <Input id="nova-professor" required maxLength={128} value={form.teacherName} onChange={e => setForm({ ...form, teacherName: e.target.value })} className="rounded-xl h-11" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nova-descricao">Descrição</Label>
            <Input id="nova-descricao" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="rounded-xl h-11" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="nova-ano">Ano</Label>
              <select id="nova-ano" value={form.year} onChange={e => setForm({ ...form, year: Number(e.target.value) })} className={campo}>
                {[1, 2, 3].map(y => <option key={y} value={y}>{y}°</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nova-curso">Curso</Label>
              <select id="nova-curso" value={form.track} onChange={e => setForm({ ...form, track: e.target.value as "ADM" | "DS" })} className={campo}>
                <option>ADM</option>
                <option>DS</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nova-vagas">Vagas</Label>
              <Input id="nova-vagas" type="number" min={1} max={100} required value={form.maxStudents} onChange={e => setForm({ ...form, maxStudents: Number(e.target.value) })} className="rounded-xl h-11" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>Cancelar</Button>
            <Button type="submit" className="rounded-xl border-0 text-white" style={{ background: PE.blue }} disabled={createM.isPending}>
              {createM.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}Criar eletiva
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ─── Students Dialog ────────────────────────────────────────────────────────── */
function StudentsDialog({ electiveId, electiveName, open, onClose }: { electiveId: number; electiveName: string; open: boolean; onClose: () => void }) {
  const { data: students = [], isLoading } = trpc.admin.listStudentsInElective.useQuery({ electiveId }, { enabled: open });
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-bold">
            <Users className="w-4 h-4" style={{ color: PE.blue }} />Alunos — {electiveName}
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="flex items-center justify-center py-10"><Loader2 className="w-6 h-6 animate-spin" style={{ color: PE.blue }} /></div>
        ) : students.length === 0 ? (
          <div className="text-center py-10 text-gray-600"><Users className="w-10 h-10 mx-auto mb-3 opacity-20" /><p>Nenhum aluno inscrito</p></div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>#</TableHead><TableHead>Aluno</TableHead><TableHead>Matrícula</TableHead><TableHead>Turma</TableHead><TableHead>Inscrito em</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {students.map((s, i) => (
                <TableRow key={s.enrollmentId}>
                  <TableCell className="text-gray-600 text-sm">{i + 1}</TableCell>
                  <TableCell className="font-medium">{s.studentName}</TableCell>
                  <TableCell className="font-mono text-sm">{s.studentMatricula}</TableCell>
                  <TableCell>{s.classroom && <span className="classroom-badge" style={{ backgroundColor: s.classroom.colorHex }}>{s.classroom.name}</span>}</TableCell>
                  <TableCell className="text-xs text-gray-600">{new Date(s.enrolledAt).toLocaleDateString("pt-BR")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ─── Elective Row ───────────────────────────────────────────────────────────── */
function ElectiveRow({ elective, onEdit, onViewStudents, onToggle, isLoading }: { elective: ElectiveWithCount; onEdit: () => void; onViewStudents: () => void; onToggle: () => void; isLoading: boolean }) {
  const pct = Math.min((elective.enrolledCount / elective.maxStudents) * 100, 100);
  const barColor = pct >= 100 ? PE.red : pct >= 80 ? PE.yellow : PE.blue;
  return (
    <TableRow className="hover:bg-gray-50/70">
      <TableCell>
        <p className="font-semibold text-sm text-gray-900">
          {elective.name}
          {!elective.isActive && <Badge variant="outline" className="ml-2 text-[10px] py-0 px-1.5">Desativada</Badge>}
        </p>
        {elective.description && <p className="text-xs text-gray-600 mt-0.5 line-clamp-1">{elective.description}</p>}
      </TableCell>
      <TableCell className="text-sm text-gray-600">{elective.track}</TableCell>
      <TableCell className="text-sm text-gray-600">{elective.teacherName}</TableCell>
      <TableCell>
        <div className="space-y-1.5 min-w-[120px]">
          <div className="flex justify-between text-xs text-gray-600">
            <span>{elective.enrolledCount}/{elective.maxStudents}</span>
            {elective.isFull && <Badge variant="destructive" className="text-[10px] py-0 px-1.5">Lotada</Badge>}
          </div>
          <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: barColor }} />
          </div>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={onViewStudents} className="h-8 px-2.5 rounded-lg text-xs hover:bg-blue-50" style={{ color: PE.blue }}>
            <Users className="w-3.5 h-3.5 mr-1" />Ver alunos
          </Button>
          <Button variant="ghost" size="sm" onClick={onEdit} className="h-8 px-2.5 rounded-lg text-xs hover:bg-gray-100">
            <Edit2 className="w-3.5 h-3.5 mr-1" />Editar
          </Button>
          <Button variant="ghost" size="sm" onClick={onToggle} disabled={isLoading} className="h-8 px-2.5 rounded-lg text-xs hover:bg-gray-100">
            {elective.isActive ? <><ToggleLeft className="w-3.5 h-3.5 mr-1" />Desativar</> : <><ToggleRight className="w-3.5 h-3.5 mr-1" />Ativar</>}
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

/* ─── Year Panel ─────────────────────────────────────────────────────────────── */
function YearPanel({ year, electives, onRefetch }: { year: number; electives: ElectiveWithCount[]; onRefetch: () => void }) {
  const [editingE, setEditingE] = useState<ElectiveWithCount | null>(null);
  const [viewingE, setViewingE] = useState<ElectiveWithCount | null>(null);
  const yearElectives = electives.filter(e => e.year === year);
  const toggleM = trpc.admin.updateElective.useMutation({
    onSuccess: () => { toast.success("Eletiva atualizada!"); onRefetch(); },
    onError: e => toast.error(e.message),
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-bold text-base text-gray-900">{year}° Ano — Eletivas</h3>
          <p className="text-xs text-gray-600">{yearElectives.length} eletiva(s)</p>
        </div>
        <Badge variant="outline" className="text-xs">{yearElectives.reduce((a, e) => a + e.enrolledCount, 0)} inscritos</Badge>
      </div>

      {yearElectives.length === 0 ? (
        <div className="text-center py-10 text-gray-600 border-2 border-dashed border-gray-100 rounded-2xl">
          <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm">Nenhuma eletiva para o {year}° ano</p>
        </div>
      ) : (
        <div className="border border-gray-100 rounded-2xl overflow-hidden shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/80">
                <TableHead className="font-semibold text-gray-600">Eletiva</TableHead>
                <TableHead className="font-semibold text-gray-600">Curso</TableHead>
                <TableHead className="font-semibold text-gray-600">Professor(a)</TableHead>
                <TableHead className="font-semibold text-gray-600">Vagas</TableHead>
                <TableHead className="font-semibold text-gray-600">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {yearElectives.map(e => <ElectiveRow key={e.id} elective={e} onEdit={() => setEditingE(e)} onViewStudents={() => setViewingE(e)} onToggle={() => toggleM.mutate({ id: e.id, isActive: !e.isActive })} isLoading={toggleM.isPending} />)}
            </TableBody>
          </Table>
        </div>
      )}

      {editingE && <EditElectiveDialog elective={editingE} open onClose={() => setEditingE(null)} onSaved={onRefetch} />}
      {viewingE && <StudentsDialog electiveId={viewingE.id} electiveName={viewingE.name} open onClose={() => setViewingE(null)} />}
    </div>
  );
}

/* ─── Main Admin Page ────────────────────────────────────────────────────────── */
export default function Admin() {
  const [, navigate] = useLocation();
  const [creating, setCreating] = useState(false);
  const utils = trpc.useUtils();
  const { data: isAuth, isLoading: checking } = trpc.admin.access.useQuery(undefined, { retry: false });
  const logoutM = trpc.studentAuth.logout.useMutation({
    onSuccess: async () => {
      await utils.invalidate();
      navigate("/login");
    },
    onError: e => toast.error(e.message),
  });

  const { data: electives = [], isLoading, refetch } = trpc.admin.listElectives.useQuery(undefined, { enabled: !!isAuth });
  const { data: report = [] } = trpc.admin.fullReport.useQuery(undefined, { enabled: !!isAuth });

  /* ── Login Gate ── */
  if (!isAuth) {
    return (
      <div className="min-h-screen flex flex-col" style={{ background: "#f0f4f8" }}>
        <PEStripe />
        <GovBar />

        <header style={{ background: PE.blue }} className="shadow-lg">
          <div className="container mx-auto px-4 h-16 flex items-center gap-3">
            <div className="w-9 h-9 bg-white/15 rounded-xl flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-white font-black text-xl tracking-tight leading-none">ELETIVA GIL</h1>
              <p className="text-white/80 text-[11px] tracking-wide mt-0.5">Painel Administrativo</p>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-xl border border-gray-100 w-full max-w-sm overflow-hidden">
            <div style={{ background: PE.blue }} className="px-7 pt-6 pb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-white font-bold text-lg leading-tight">Acesso Admin</h2>
                  <p className="text-white/80 text-xs">Painel de Gerenciamento</p>
                </div>
              </div>
            </div>
            <PEStripe h="3px" />
            <div className="px-7 py-6 space-y-4 text-sm text-gray-600">
              {checking ? (
                <p role="status" className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />Conferindo seu acesso...
                </p>
              ) : (
                <>
                  <p>Entre com a matrícula de um administrador para abrir o painel.</p>
                  <button
                    className="w-full py-3.5 rounded-xl font-bold text-white transition-opacity hover:opacity-90"
                    style={{ background: PE.blue }}
                    onClick={() => navigate("/login")}>
                    Ir para a entrada
                  </button>
                </>
              )}
            </div>
          </div>
        </main>

        <footer style={{ background: PE.blue }}>
          <div className="container mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src="/images/governo.png" alt="" className="h-7 w-auto object-contain" onError={e => { (e.target as HTMLImageElement).style.display="none"; }} />
              <img src="/images/bandeira.png" alt="" className="h-6 w-auto object-contain rounded" onError={e => { (e.target as HTMLImageElement).style.display="none"; }} />
            </div>
            <p className="text-white/80 text-xs">Governo do Estado de Pernambuco — Secretaria de Educação</p>
          </div>
          <PEStripe h="4px" />
        </footer>
      </div>
    );
  }

  /* ── Export Excel ── */
  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    for (const year of [1,2,3]) {
      const yd = report.filter(r => r.electiveYear === year);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(yd.map((r,i) => ({
        "#": i+1, Aluno: r.studentName, "Matrícula": r.studentMatricula, Turma: r.classroomName??"",
        Ano: `${r.classroomYear}° Ano`, Curso: r.classroomTrack??"", Eletiva: r.electiveName,
        "Professor(a)": r.teacherName, "Data": new Date(r.enrolledAt).toLocaleDateString("pt-BR"),
      }))), `${year}° Ano`);
    }
    const abas = new Set(["1° ano", "2° ano", "3° ano"]);
    // Agrupa pelo id: eletivas de anos diferentes podem ter o mesmo nome
    for (const id of Array.from(new Set(report.map(r => r.electiveId)))) {
      const d = report.filter(r => r.electiveId === id);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.map((r,i) => ({
        "#": i+1, Aluno: r.studentName, "Matrícula": r.studentMatricula, Turma: r.classroomName??"",
        Ano: `${r.classroomYear}° Ano`, Curso: r.classroomTrack??"", "Data": new Date(r.enrolledAt).toLocaleDateString("pt-BR"),
      }))), nomeDeAba(d[0].electiveName, abas));
    }
    XLSX.writeFile(wb, `eletivas_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Planilha exportada!");
  };

  /* ── Export PDF ── */
  const exportPDF = () => {
    const yl: Record<number,string> = {1:"1° Ano",2:"2° Ano",3:"3° Ano"};
    let html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/><title>Relatório Eletivas</title><style>
      body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:20px}
      .stripe{height:5px;background:linear-gradient(90deg,#003087 65%,#F5C518 65% 80%,#C8102E 80%);margin-bottom:12px}
      .gov{background:#003087;color:white;padding:10px 16px;margin-bottom:16px}
      .gov h1{font-size:16px;margin:0}.gov p{font-size:10px;margin:2px 0 0;opacity:.8}
      h2{color:#003087;font-size:14px;margin-top:24px;border-bottom:2px solid #003087;padding-bottom:4px}
      h3{color:#444;font-size:12px;margin-top:16px}
      table{width:100%;border-collapse:collapse;margin-bottom:12px}
      th{background:#003087;color:white;padding:5px 8px;text-align:left}
      td{padding:4px 8px;border-bottom:1px solid #e5e7eb}
      tr:nth-child(even) td{background:#f9fafb}
    </style></head><body>
    <div class="stripe"></div>
    <div class="gov"><h1>ELETIVA GIL — Relatório de Inscrições</h1><p>ETE GIL RODRIGUES— Governo do Estado de Pernambuco — Secretaria de Educação</p></div>
    <p style="color:#666;font-size:10px;margin-bottom:20px">Gerado em: ${new Date().toLocaleString("pt-BR")} | Total: ${report.length} inscrições</p>`;
    for (const year of [1,2,3]) {
      const yd = report.filter(r => r.electiveYear === year);
      if (!yd.length) continue;
      html += `<h2>${yl[year]}</h2>`;
      const names = Array.from(new Set(yd.map(r => r.electiveName)));
      for (const n of names) {
        const d = yd.filter(r => r.electiveName === n);
        html += `<h3>${escaparHtml(n)} — ${escaparHtml(d[0]?.teacherName)} (${d.length} alunos)</h3>
          <table><thead><tr><th>#</th><th>Aluno</th><th>Matrícula</th><th>Turma</th><th>Inscrito em</th></tr></thead><tbody>
          ${d.map((r,i) => `<tr><td>${i+1}</td><td>${escaparHtml(r.studentName)}</td><td>${escaparHtml(r.studentMatricula)}</td><td>${escaparHtml(r.classroomName)}</td><td>${new Date(r.enrolledAt).toLocaleDateString("pt-BR")}</td></tr>`).join("")}
          </tbody></table>`;
      }
    }
    html += `</body></html>`;
    const w = window.open("","_blank");
    if (!w) {
      toast.error("Permita janelas neste site para abrir o relatório.");
      return;
    }
    w.document.write(html); w.document.close(); w.print();
  };

  const totalEnrolled = electives.reduce((a, e) => a + e.enrolledCount, 0);

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#f0f4f8" }}>
      <PEStripe />
      <GovBar />

      {/* Header */}
      <header style={{ background: PE.blue }} className="sticky top-0 z-50 shadow-lg">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-white/15 rounded-xl flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-white font-black text-xl tracking-tight leading-none">ELETIVA GIL</h1>
              <p className="text-white/80 text-[11px] tracking-wide mt-0.5 hidden sm:block">Painel Administrativo — ETE GIL RODRIGUES</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <img src="/images/governo.png" alt="" className="h-7 w-auto object-contain hidden md:block mr-1"
              onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
            <Button variant="ghost" size="sm" className="text-white/70 hover:text-white hover:bg-white/10 rounded-lg" onClick={() => navigate("/login")}>
              <ArrowLeft className="w-4 h-4 mr-1.5" /><span className="hidden sm:inline">Voltar</span>
            </Button>
            <Button variant="ghost" size="sm" className="text-white/70 hover:text-white hover:bg-white/10 rounded-lg"
              onClick={() => logoutM.mutate()} disabled={logoutM.isPending}>
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-6 space-y-5">

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Eletivas", value: electives.filter(e => e.isActive).length, icon: BookOpen, color: PE.blue },
            { label: "Inscrições", value: totalEnrolled, icon: Users, color: PE.blue },
            { label: "Lotadas", value: electives.filter(e => e.isFull).length, icon: School, color: PE.red },
            { label: "Vagas Livres", value: electives.filter(e => e.isActive).reduce((a, e) => a + Math.max(e.maxStudents - e.enrolledCount, 0), 0), icon: ChevronRight, color: "#15803d" },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-2" style={{ background: s.color + "15" }}>
                <s.icon className="w-4 h-4" style={{ color: s.color }} />
              </div>
              <p className="text-2xl font-black" style={{ color: s.color }}>{s.value}</p>
              <p className="text-xs text-gray-600">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Export */}
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportExcel} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border-0" disabled={!report.length}>
            <FileSpreadsheet className="w-4 h-4 mr-2" />Exportar Excel
          </Button>
          <Button onClick={exportPDF} variant="outline" className="rounded-xl border-2 hover:bg-blue-50 font-semibold"
            style={{ color: PE.blue, borderColor: PE.blue }} disabled={!report.length}>
            <FileText className="w-4 h-4 mr-2" />Exportar PDF
          </Button>
          {!report.length && <p className="text-xs text-gray-600 self-center">Sem inscrições registradas</p>}
        </div>

        {/* Tabs */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="w-8 h-8 animate-spin" style={{ color: PE.blue }} /></div>
        ) : (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <Tabs defaultValue="periodos">
              <div className="px-6 pt-5 pb-0 border-b border-gray-100">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-black text-gray-900 text-base">Gerenciamento</h2>
                  <Button size="sm" className="rounded-xl border-0 text-white" style={{ background: PE.blue }} onClick={() => setCreating(true)}>
                    <Plus className="w-4 h-4 mr-1.5" />Nova eletiva
                  </Button>
                </div>
                <TabsList className="bg-gray-100/80 mb-0 h-auto gap-1 p-1 rounded-xl flex-wrap">
                  <TabsTrigger value="periodos" className="rounded-lg text-sm gap-1.5 data-[state=active]:shadow-sm">
                    <Calendar className="w-3.5 h-3.5" />Períodos
                  </TabsTrigger>
                  {["1","2","3"].map(y => (
                    <TabsTrigger key={y} value={y} className="rounded-lg text-sm data-[state=active]:shadow-sm">{y}° Ano</TabsTrigger>
                  ))}
                  <TabsTrigger value="alunos" className="rounded-lg text-sm gap-1.5 data-[state=active]:shadow-sm">
                    <Users className="w-3.5 h-3.5" />Alunos
                  </TabsTrigger>
                  <TabsTrigger value="all" className="rounded-lg text-sm data-[state=active]:shadow-sm">Todas</TabsTrigger>
                  <TabsTrigger value="historico" className="rounded-lg text-sm data-[state=active]:shadow-sm">Histórico</TabsTrigger>
                </TabsList>
              </div>
              <div className="p-6">
                <TabsContent value="periodos"><PeriodsTab /></TabsContent>
                <TabsContent value="alunos"><StudentsTab /></TabsContent>
                <TabsContent value="historico"><HistoryTab /></TabsContent>
                {[1,2,3].map(y => (
                  <TabsContent key={y} value={String(y)}>
                    <YearPanel year={y} electives={electives} onRefetch={refetch} />
                  </TabsContent>
                ))}
                <TabsContent value="all">
                  <div className="space-y-8">
                    {[1,2,3].map(y => (
                      <div key={y}>
                        <h3 className="text-xs font-black uppercase tracking-widest mb-3" style={{ color: PE.blue }}>{y}° Ano</h3>
                        <YearPanel year={y} electives={electives} onRefetch={refetch} />
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </div>
            </Tabs>
          </div>
        )}
      </main>

      {creating && <CreateElectiveDialog onClose={() => setCreating(false)} onSaved={refetch} />}

      {/* Footer */}
      <footer style={{ background: PE.blue }} className="mt-auto">
        <div className="container mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <img src="/images/governo.png" alt="" className="h-9 w-auto object-contain" onError={e => { (e.target as HTMLImageElement).style.display="none"; }} />
            <div className="w-px h-7 bg-white/20" />
            <img src="/images/bandeira.png" alt="" className="h-8 w-auto object-contain rounded shadow" onError={e => { (e.target as HTMLImageElement).style.display="none"; }} />
          </div>
          <div className="text-center sm:text-right">
            <p className="text-white font-semibold text-xs tracking-wide">ETE ADVOGADO JOSÉ DAVID GIL RODRIGUES</p>
            <p className="text-white/80 text-[11px] mt-0.5">Governo do Estado de Pernambuco — Secretaria de Educação</p>
          </div>
        </div>
        <PEStripe h="4px" />
      </footer>
    </div>
  );
}
