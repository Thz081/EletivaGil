import { useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useStudentAuth } from "@/hooks/useStudentAuth";
import { useVacancies } from "@/hooks/useVacancies";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  GraduationCap, LogOut, BookOpen, Users, CheckCircle2,
  XCircle, Lock, Clock,
} from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

// ─── Barra de vagas ──────────────────────────────────────────────────────────
function VacancyBar({ enrolled, max }: { enrolled: number; max: number }) {
  const pct = Math.min((enrolled / max) * 100, 100);
  const color = pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-yellow-500" : "bg-primary";
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{enrolled} {enrolled === 1 ? "inscrito" : "inscritos"}</span>
        <span className={pct >= 100 ? "text-destructive font-medium" : ""}>
          {max - enrolled === 1 ? "1 vaga livre" : `${Math.max(max - enrolled, 0)} vagas livres`}
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ─── Card da eletiva em que o aluno está inscrito (destaque) ─────────────────
function EnrolledCard({
  elective,
  enrolledCount,
  maxStudents,
  onUnenroll,
  isLoading,
  periodOpen,
}: {
  elective: { id: number; name: string; teacherName: string; description?: string | null };
  enrolledCount: number;
  maxStudents: number;
  onUnenroll: () => void;
  isLoading: boolean;
  periodOpen: boolean;
}) {
  return (
    <div className="rounded-2xl border-2 border-primary bg-primary/5 p-5 shadow-md animate-slide-up">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-4 h-4 text-white" />
            </div>
            <span className="text-xs font-semibold text-primary uppercase tracking-wide">Sua inscrição</span>
          </div>
          <h3 className="font-bold text-foreground text-lg leading-tight mt-1">{elective.name}</h3>
          <p className="text-sm text-muted-foreground mt-0.5">{elective.teacherName}</p>
          {elective.description && (
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{elective.description}</p>
          )}
        </div>
        <Badge className="bg-primary text-white border-0 flex-shrink-0">Inscrito ✓</Badge>
      </div>

      <VacancyBar enrolled={enrolledCount} max={maxStudents} />

      {periodOpen && (
        <div className="mt-4 pt-4 border-t border-primary/20">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="w-full text-destructive border-destructive/30 hover:bg-destructive/5 hover:text-destructive"
                disabled={isLoading}
              >
                Cancelar inscrição
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancelar a inscrição em {elective.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Sua vaga fica livre na hora e outra pessoa pode ocupá-la antes de você voltar.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Manter inscrição</AlertDialogCancel>
                <AlertDialogAction onClick={onUnenroll}>Cancelar inscrição</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </div>
  );
}

// ─── Card de eletiva disponível ───────────────────────────────────────────────
function AvailableCard({
  elective,
  isFull,
  enrolledCount,
  maxStudents,
  onEnroll,
  isLoading,
  bloqueio,
}: {
  elective: { id: number; name: string; teacherName: string; description?: string | null };
  isFull: boolean;
  enrolledCount: number;
  maxStudents: number;
  onEnroll: () => void;
  isLoading: boolean;
  bloqueio: string | null;
}) {
  return (
    <div className={`rounded-xl border p-4 bg-white shadow-sm animate-slide-up ${isFull ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            {isFull ? (
              <XCircle className="w-3.5 h-3.5 text-destructive flex-shrink-0" />
            ) : (
              <BookOpen className="w-3.5 h-3.5 text-primary flex-shrink-0" />
            )}
            <h3 className="font-semibold text-foreground text-sm leading-tight">{elective.name}</h3>
          </div>
          <p className="text-xs text-muted-foreground">{elective.teacherName}</p>
          {elective.description && (
            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed line-clamp-2">
              {elective.description}
            </p>
          )}
        </div>
        <Badge variant={isFull ? "destructive" : "outline"} className="text-xs flex-shrink-0">
          {isFull ? "Lotada" : "Disponível"}
        </Badge>
      </div>

      <VacancyBar enrolled={enrolledCount} max={maxStudents} />

      <div className="mt-3 pt-3 border-t border-border/60">
        {isFull ? (
          <Button variant="outline" size="sm" className="w-full" disabled>
            Vagas esgotadas
          </Button>
        ) : bloqueio ? (
          <Button variant="outline" size="sm" className="w-full" disabled>
            {bloqueio}
          </Button>
        ) : (
          <Button
            size="sm"
            className="w-full pe-gradient border-0 hover:opacity-90"
            onClick={onEnroll}
            disabled={isLoading}
          >
            Inscrever-se
          </Button>
        )}
      </div>
    </div>
  );
}

// ─── Banner de período fechado ────────────────────────────────────────────────
function ClosedPeriodBanner({ period }: { period?: { startDate: string | Date; endDate: string | Date } | null }) {
  const now = new Date();
  const start = period?.startDate ? new Date(period.startDate) : null;

  const msg = start && start > now
    ? `As inscrições abrem em ${format(start, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}.`
    : "O período de inscrições está encerrado.";

  return (
    <Alert className="border-amber-300 bg-amber-50 mb-6">
      <Lock className="w-4 h-4 text-amber-600" />
      <AlertDescription className="text-amber-800 font-medium">
        ⏰ {msg} Entre em contato com a coordenação para mais informações.
      </AlertDescription>
    </Alert>
  );
}

// ─── Dashboard principal ──────────────────────────────────────────────────────
export default function Dashboard() {
  const [, navigate] = useLocation();
  const { student, isLoading: authLoading } = useStudentAuth();
  const utils = trpc.useUtils();
  const logoutMutation = trpc.studentAuth.logout.useMutation({
    onSuccess: async () => {
      // Computador compartilhado: nada do aluno anterior fica em memória
      await utils.invalidate();
      utils.studentAuth.me.setData(undefined, null);
      navigate("/login");
    },
  });
  const { vacancies, connected } = useVacancies();

  useEffect(() => {
    if (!authLoading && !student) navigate("/login");
  }, [authLoading, student, navigate]);

  const year = student?.classroom?.year ?? 1;
  const classroomName = student?.classroom?.name ?? "";
  const classroomColorHex = student?.classroom?.colorHex ?? "#2980B9";

  const { data: electives = [], isLoading: electivesLoading } = trpc.electives.available.useQuery(undefined, {
    enabled: !!student,
  });

  const { data: myEnrollment } = trpc.electives.myEnrollment.useQuery(undefined, { enabled: !!student });
  const { data: enrollmentPeriod } = trpc.electives.enrollmentPeriod.useQuery(undefined, { enabled: !!student });
  const { data: isEnrollmentOpen } = trpc.electives.isEnrollmentOpen.useQuery(undefined, { enabled: !!student });

  const enrollMutation = trpc.enrollment.enroll.useMutation({
    onSuccess: async () => {
      await utils.electives.myEnrollment.invalidate();
      toast.success("Inscrição realizada com sucesso! ✓");
    },
    onError: (err) => toast.error(err.message),
  });

  const unenrollMutation = trpc.enrollment.unenroll.useMutation({
    onSuccess: async () => {
      await utils.electives.myEnrollment.invalidate();
      toast.success("Inscrição cancelada.");
    },
    onError: (err) => toast.error(err.message),
  });

  const isActionLoading = enrollMutation.isPending || unenrollMutation.isPending;
  const enrolledElectiveId = myEnrollment?.electiveId ?? null;

  // Separa eletiva inscrita das outras
  const enrolledElective = electives.find((e) => e.id === enrolledElectiveId) ?? null;
  const otherElectives = electives.filter((e) => e.id !== enrolledElectiveId);

  // Até o WebSocket responder, vale a contagem que veio com a lista
  function getVacancyData(elective: (typeof electives)[number]) {
    const aoVivo = vacancies[elective.id];
    return {
      enrolled: aoVivo?.enrolledCount ?? elective.enrolledCount,
      max: aoVivo?.maxStudents ?? elective.maxStudents,
      isFull: aoVivo?.isFull ?? elective.isFull,
    };
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!student) return null;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="pe-gradient shadow-md">
        <div className="container flex items-center justify-between h-14 px-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-white font-bold text-base font-heading">ELETIVA GIL</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Sair"
            className="text-white hover:bg-white/10 hover:text-white gap-1.5 h-8"
            onClick={() => logoutMutation.mutate()}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-sm">Sair</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 container px-4 py-6 max-w-2xl mx-auto">

        {/* Saudação + turma */}
        <div className="mb-6 flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-white font-bold text-xs"
            style={{ backgroundColor: classroomColorHex }}
          >
            {classroomName.slice(0, 2)}
          </div>
          <div>
            <p className="font-bold text-foreground leading-tight">
              {student?.name?.split(" ")[0]}
            </p>
            <p className="text-xs text-muted-foreground">{classroomName} · {year}° ano</p>
          </div>
        </div>

        {/* Banner de período fechado */}
        {isEnrollmentOpen === false && (
          <ClosedPeriodBanner period={enrollmentPeriod} />
        )}

        {isEnrollmentOpen && enrollmentPeriod && (
          <p className="mb-6 flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
            <Clock aria-hidden="true" className="w-4 h-4 text-primary flex-shrink-0" />
            <span>
              Inscrições abertas até{" "}
              <strong>{format(new Date(enrollmentPeriod.endDate), "dd/MM 'às' HH:mm", { locale: ptBR })}</strong>.
            </span>
          </p>
        )}

        {/* Eletiva inscrita — em destaque */}
        {enrolledElective && (
          <div className="mb-6">
            <EnrolledCard
              elective={enrolledElective}
              enrolledCount={getVacancyData(enrolledElective).enrolled}
              maxStudents={getVacancyData(enrolledElective).max}
              onUnenroll={() => unenrollMutation.mutate({ electiveId: enrolledElective.id })}
              isLoading={isActionLoading}
              periodOpen={!!isEnrollmentOpen}
            />
          </div>
        )}

        {/* Outras eletivas */}
        {!electivesLoading && otherElectives.length > 0 && (
          <div>
            {enrolledElective ? (
              <p className="text-xs text-muted-foreground mb-3 font-medium uppercase tracking-wide">
                Outras eletivas
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mb-3 font-medium uppercase tracking-wide">
                Escolha uma eletiva
              </p>
            )}

            <p role="status" className="text-xs text-muted-foreground mb-3 flex items-center gap-2">
              {connected ? <><span aria-hidden="true" className="live-dot" />Vagas ao vivo</> : "Reconectando às vagas ao vivo..."}
            </p>

            <div className="space-y-3">
              {otherElectives.map((e) => {
                const v = getVacancyData(e);
                return (
                  <AvailableCard
                    key={e.id}
                    elective={e}
                    isFull={v.isFull}
                    enrolledCount={v.enrolled}
                    maxStudents={v.max}
                    onEnroll={() => enrollMutation.mutate({ electiveId: e.id })}
                    isLoading={isActionLoading}
                    bloqueio={!isEnrollmentOpen ? "Inscrições fechadas" : enrolledElective ? "Você já tem uma eletiva" : null}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Estado vazio — sem eletivas para o ano */}
        {!electivesLoading && electives.length === 0 && (
          <div className="text-center py-12">
            <BookOpen className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
            <p className="text-muted-foreground">Nenhuma eletiva disponível para a sua turma.</p>
          </div>
        )}

        {/* Loading */}
        {electivesLoading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 rounded-xl bg-muted animate-pulse" />
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-white/80 py-3">
        <div className="container px-4 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} ETE ADVOGADO JOSÉ DAVID GIL RODRIGUES — ELETIVA GIL. Governo do Estado de Pernambuco — Secretaria de Educação.
        </div>
      </footer>
    </div>
  );
}
