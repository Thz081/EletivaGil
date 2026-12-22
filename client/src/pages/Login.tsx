import { useState, useRef } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Loader2, BookOpen, Users, ShieldCheck } from "lucide-react";

/* ─── PE Brand ───────────────────────────────────────────────────────────────
   Azul oficial: #003087 | Amarelo: #F5C518 | Vermelho: #C8102E
   Faixa: azul 65% | amarelo 15% | vermelho 20%
*/
const PE = {
  blue:   "#003087",
  yellow: "#F5C518",
  red:    "#C8102E",
  stripe: "linear-gradient(90deg, #003087 0% 65%, #F5C518 65% 80%, #C8102E 80% 100%)",
};

function PEStripe({ h = "5px" }: { h?: string }) {
  return <div style={{ height: h, background: PE.stripe, flexShrink: 0 }} />;
}

/* ─── Gov Identity Bar ───────────────────────────────────────────────────────
   Barra institucional fina no topo — padrão sites do Gov PE
*/
function GovBar() {
  return (
    <div style={{ background: PE.blue }} className="w-full">
      <div className="container mx-auto px-4 h-10 flex items-center justify-between gap-4">
        {/* Left: logo + nome */}
        <div className="flex items-center gap-2.5">
          <img
            src="/images/governo.png"
            alt="Governo de Pernambuco"
            className="h-7 w-auto object-contain"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
          <span className="text-white text-xs font-semibold tracking-wide hidden sm:block">
            Governo do Estado de Pernambuco
          </span>
          <span className="text-white text-xs font-semibold tracking-wide sm:hidden">
            Gov. Pernambuco
          </span>
        </div>
        {/* Right: bandeira */}
        <div className="flex items-center gap-2">
          <img
            src="/images/bandeira.png"
            alt="Bandeira de Pernambuco"
            className="h-6 w-auto object-contain rounded shadow-sm"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
          <span className="text-white/50 text-[10px] hidden md:block">PE</span>
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  const [, navigate] = useLocation();
  const [matricula, setMatricula] = useState("");
  const [dia, setDia] = useState("");
  const [mes, setMes] = useState("");
  const [ano, setAno] = useState("");
  const [error, setError] = useState("");

  const mesRef = useRef<HTMLInputElement>(null);
  const anoRef = useRef<HTMLInputElement>(null);

  const utils = trpc.useUtils();
  const loginMutation = trpc.studentAuth.login.useMutation({
    onSuccess: async ({ isAdmin }) => {
      await utils.invalidate();
      navigate(isAdmin ? "/admin" : "/dashboard");
    },
    onError: (err) => setError(err.message),
  });

  function handleDia(v: string) {
    const c = v.replace(/\D/g, "").slice(0, 2);
    setDia(c);
    if (c.length === 2) mesRef.current?.focus();
  }
  function handleMes(v: string) {
    const c = v.replace(/\D/g, "").slice(0, 2);
    setMes(c);
    if (c.length === 2) anoRef.current?.focus();
  }
  function handleAno(v: string) { setAno(v.replace(/\D/g, "").slice(0, 4)); }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!matricula.trim()) { setError("Informe sua matrícula."); return; }
    if (dia.length < 2 || mes.length < 2 || ano.length < 4) {
      setError("Informe a data de nascimento completa."); return;
    }
    const dateStr = `${ano}-${mes.padStart(2, "0")}-${dia.padStart(2, "0")}`;
    const data = new Date(`${dateStr}T00:00:00Z`);
    if (isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== dateStr) { setError("Data de nascimento inválida."); return; }
    loginMutation.mutate({ matricula: matricula.trim().toUpperCase(), birthDate: dateStr });
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#f0f4f8" }}>

      {/* 1. Faixa tricolor PE */}
      <PEStripe />

      {/* 2. Barra institucional */}
      <GovBar />

      {/* 3. Header principal */}
      <header style={{ background: PE.blue }} className="shadow-lg">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Ícone */}
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-white font-black text-xl tracking-tight leading-none">
                ELETIVA GIL
              </h1>
              <p className="text-white/55 text-[11px] tracking-wide mt-0.5">
                ETE GIL RODRIGUES · Sistema de Inscrições
              </p>
            </div>
          </div>
          {/* Dots PE no desktop */}
          <div className="hidden sm:flex items-center gap-1.5">
            {[PE.blue, PE.yellow, PE.red].map((c, i) => (
              <span
                key={i}
                className="w-2.5 h-2.5 rounded-full border-2 border-white/30"
                style={{ background: c === PE.blue ? "white" : c }}
              />
            ))}
            <span className="ml-2 text-white/50 text-xs">Secretaria de Educação</span>
          </div>
        </div>
      </header>

      {/* 4. Conteúdo */}
      <main className="flex-1 flex items-center justify-center py-10 px-4">
        <div className="w-full max-w-5xl grid lg:grid-cols-2 gap-10 items-start">

          {/* ── Lado esquerdo: informações ── */}
          <div className="space-y-6 pt-2 order-2 lg:order-1">
            {/* Badge ano */}
            <div className="inline-flex items-center gap-2 text-white text-sm font-semibold px-4 py-2 rounded-full shadow-md"
              style={{ background: PE.blue }}>
              <BookOpen className="w-4 h-4" />
              Eletivas {new Date().getFullYear()}
            </div>

            <div>
              <h2 className="text-4xl font-black text-gray-900 leading-tight">
                Inscreva-se na<br />
                <span style={{ color: PE.blue }}>sua eletiva</span>
              </h2>
              <p className="text-gray-500 mt-3 text-sm leading-relaxed max-w-sm">
                Acesse com sua matrícula e data de nascimento para ver e se inscrever na eletiva do seu ano.
              </p>
            </div>

            {/* Cards de info */}
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: Users, value: "Ao vivo", label: "vagas atualizadas na hora" },
                { icon: BookOpen, value: "1", label: "eletiva por aluno" },
              ].map(({ icon: Icon, value, label }) => (
                <div key={label} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
                    style={{ background: PE.blue + "15" }}>
                    <Icon className="w-4 h-4" style={{ color: PE.blue }} />
                  </div>
                  <p className="text-2xl font-black" style={{ color: PE.blue }}>{value}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{label}</p>
                </div>
              ))}
            </div>

            {/* Aviso ADM */}
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-4">
              <span className="text-lg leading-none mt-0.5">ℹ️</span>
              <p className="text-sm text-amber-800">
                <span className="font-semibold">Turmas 1° A DS e 1° B DS</span> não podem se inscrever em eletivas.
              </p>
            </div>

            {/* Bloco PE — desktop only */}
            <div className="hidden lg:flex items-center gap-4 p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
              <img src="/images/governo.png" alt="Governo PE" className="h-10 w-auto object-contain"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              <div className="w-px h-8 bg-gray-200" />
              <img src="/images/bandeira.png" alt="Bandeira PE" className="h-9 w-auto object-contain rounded"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              <div>
                <p className="text-xs text-gray-400">Sistema oficial da</p>
                <p className="text-sm font-bold" style={{ color: PE.blue }}>ETE GIL RODRIGUES</p>
              </div>
            </div>
          </div>

          {/* ── Lado direito: formulário ── */}
          <div className="bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden order-1 lg:order-2">

            {/* Header do card */}
            <div style={{ background: PE.blue }} className="px-7 pt-6 pb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-white font-bold text-lg leading-tight">Acesso do Aluno</h3>
                  <p className="text-white/60 text-xs mt-0.5">Entre com seus dados escolares</p>
                </div>
              </div>
            </div>

            {/* Faixa tricolor no card */}
            <PEStripe h="3px" />

            {/* Campos */}
            <form onSubmit={handleSubmit} className="px-7 py-6 space-y-5">
              {/* Matrícula */}
              <div className="space-y-1.5">
                <Label htmlFor="matricula" className="text-sm font-semibold text-gray-700">Matrícula</Label>
                <Input
                  id="matricula"
                  type="text" inputMode="text" placeholder="Ex: 3868334"
                  value={matricula} onChange={(e) => setMatricula(e.target.value.toUpperCase())}
                  className="h-12 font-mono tracking-widest text-center text-base rounded-xl border-gray-200 focus:border-[#003087]"
                  autoComplete="username" disabled={loginMutation.isPending}
                />
              </div>

              {/* Data de Nascimento */}
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold text-gray-700">Data de Nascimento</legend>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { placeholder: "DD", label: "Dia", value: dia, onChange: handleDia, ref: undefined },
                    { placeholder: "MM", label: "Mês", value: mes, onChange: handleMes, ref: mesRef },
                    { placeholder: "AAAA", label: "Ano", value: ano, onChange: handleAno, ref: anoRef },
                  ].map(({ placeholder, label, value, onChange, ref }) => (
                    <div key={label} className="space-y-1">
                      <Label htmlFor={`nascimento-${label}`} className="block text-xs font-normal text-gray-600 text-center">{label}</Label>
                      <Input
                        id={`nascimento-${label}`}
                        ref={ref}
                        type="text" inputMode="numeric" placeholder={placeholder}
                        maxLength={placeholder === "AAAA" ? 4 : 2}
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        className="h-12 text-center font-mono text-base tracking-widest rounded-xl border-gray-200 focus:border-[#003087]"
                        disabled={loginMutation.isPending}
                      />
                    </div>
                  ))}
                </div>
              </fieldset>

              {/* Erro */}
              {error && (
                <Alert variant="destructive" className="py-2.5 rounded-xl">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-sm">{error}</AlertDescription>
                </Alert>
              )}

              {/* Botão */}
              <button
                type="submit"
                disabled={loginMutation.isPending}
                className="w-full h-13 py-3.5 rounded-xl font-bold text-base text-white transition-all duration-200 disabled:opacity-60 flex items-center justify-center gap-2"
                style={{ background: PE.blue, boxShadow: `0 4px 16px ${PE.blue}40` }}
                onMouseEnter={(e) => { if (!loginMutation.isPending) (e.target as HTMLElement).style.opacity = "0.92"; }}
                onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = "1"; }}
              >
                {loginMutation.isPending
                  ? <><Loader2 className="w-4 h-4 animate-spin" />Verificando...</>
                  : "Entrar no Sistema"}
              </button>

              {/* Link admin */}
              <p className="text-xs text-center text-gray-400 pt-1">
                Acesso administrativo?{" "}
                <a href="/admin" className="font-semibold hover:underline" style={{ color: PE.blue }}>
                  Painel Admin
                </a>
              </p>
            </form>
          </div>

        </div>
      </main>

      {/* 5. Footer */}
      <footer style={{ background: PE.blue }} className="mt-auto">
        <div className="container mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Logos */}
          <div className="flex items-center gap-4">
            <img src="/images/governo.png" alt="Governo PE" className="h-9 w-auto object-contain"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
            <div className="w-px h-7 bg-white/20" />
            <img src="/images/bandeira.png" alt="Bandeira PE" className="h-8 w-auto object-contain rounded shadow"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
          </div>
          {/* Texto */}
          <div className="text-center sm:text-right">
            <p className="text-white font-semibold text-xs tracking-wide">
              ETE ADVOGADO JOSÉ DAVID GIL RODRIGUES
            </p>
            <p className="text-white/50 text-[11px] mt-0.5">
              Governo do Estado de Pernambuco — Secretaria de Educação
            </p>
          </div>
        </div>
        <PEStripe h="4px" />
      </footer>

    </div>
  );
}
