import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, btnCls, fieldCls, linkCls } from "@/components/sheet/AuthShell";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { expirada?: string } =>
    typeof s["expirada"] === "string" ? { expirada: s["expirada"] } : {},
  head: () => ({
    meta: [
      { title: "Entrar — SPAM MODELOS" },
      { name: "description", content: "Acesso restrito." },
      { property: "og:title", content: "Entrar — SPAM MODELOS" },
      { property: "og:description", content: "Acesso restrito." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Step = "login" | "forgot" | "enroll" | "challenge" | "loading";
const MAX_FAILS = 5;
const LOCK_MS = 60_000;

function translate(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "E-mail ainda não confirmado.";
  if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Aguarde alguns minutos.";
  if (m.includes("invalid totp") || m.includes("invalid code") || m.includes("expired")) return "Código inválido ou expirado.";
  if (m.includes("fetch")) return "Falha de conexão. Verifique a internet e tente novamente.";
  return "Não foi possível concluir. Tente novamente.";
}

function AuthPage() {
  const navigate = useNavigate();
  const { expirada } = Route.useSearch();
  const [step, setStep] = useState<Step>("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(expirada ? "Sessão encerrada por inatividade." : null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [enroll, setEnroll] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);

  async function nextStep() {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!aal) return setStep("login");
    if (aal.currentLevel === "aal2") return navigate({ to: "/planilha", replace: true });
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp.find((f) => f.status === "verified");
    if (verified) {
      setFactorId(verified.id);
      return setStep("challenge");
    }
    for (const f of factors?.all ?? []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `SPAM MODELOS ${Date.now()}` });
    if (e || !data) {
      setError(translate(e?.message ?? ""));
      return setStep("login");
    }
    setEnroll({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setStep("enroll");
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => (data.user ? nextStep() : setStep("login")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (Date.now() < lockedUntil) {
      setError(`Muitas tentativas. Aguarde ${Math.ceil((lockedUntil - Date.now()) / 1000)} segundos.`);
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) {
      const n = fails + 1;
      setFails(n);
      if (n >= MAX_FAILS) {
        setLockedUntil(Date.now() + LOCK_MS);
        setFails(0);
      }
      setError(translate(err.message));
      return;
    }
    setPassword("");
    setFails(0);
    await nextStep();
  }

  async function onVerify(e: FormEvent) {
    e.preventDefault();
    const id = step === "enroll" ? enroll?.factorId : factorId;
    if (!id) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code: code.trim() });
    setBusy(false);
    if (err) return setError(translate(err.message));
    navigate({ to: "/planilha", replace: true });
  }

  async function onForgot(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (err) return setError(translate(err.message));
    setInfo("Se o e-mail estiver autorizado, você receberá um link para redefinir a senha.");
  }

  async function cancel() {
    await supabase.auth.signOut();
    setCode("");
    setEnroll(null);
    setStep("login");
  }

  const msg = (
    <>
      {error && <p role="alert" className="mb-3 border border-destructive px-3 py-2 text-sm text-destructive">{error}</p>}
      {info && <p className="mb-3 border border-border px-3 py-2 text-sm">{info}</p>}
    </>
  );

  if (step === "loading") return <AuthShell><p className="text-center text-sm text-muted-foreground">Carregando...</p></AuthShell>;

  if (step === "forgot")
    return (
      <AuthShell>
        {msg}
        <form onSubmit={onForgot} className="space-y-3">
          <label className="block text-sm">E-mail
            <input type="email" required autoComplete="email" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button disabled={busy} className={btnCls}>Enviar link de recuperação</button>
          <button type="button" className={linkCls} onClick={() => { setInfo(null); setError(null); setStep("login"); }}>Voltar</button>
        </form>
      </AuthShell>
    );

  if (step === "enroll" || step === "challenge")
    return (
      <AuthShell>
        {msg}
        <form onSubmit={onVerify} className="space-y-3">
          {step === "enroll" && enroll ? (
            <div className="space-y-2 text-sm">
              <p>Configure a autenticação em dois fatores: escaneie o código abaixo com um aplicativo autenticador (Google Authenticator, 1Password, Bitwarden, Authy).</p>
              <img src={enroll.qr} alt="QR code para o aplicativo autenticador" className="mx-auto h-44 w-44 bg-foreground p-2" />
              <p className="break-all font-mono text-xs text-muted-foreground">Chave manual: {enroll.secret}</p>
            </div>
          ) : (
            <p className="text-sm">Digite o código de 6 dígitos do seu aplicativo autenticador.</p>
          )}
          <label className="block text-sm">Código de verificação
            <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus className={fieldCls} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </label>
          <button disabled={busy} className={btnCls}>Verificar</button>
          <button type="button" className={linkCls} onClick={cancel}>Cancelar e sair</button>
        </form>
      </AuthShell>
    );

  return (
    <AuthShell>
      {msg}
      <form onSubmit={onLogin} className="space-y-3">
        <label className="block text-sm">E-mail
          <input type="email" required autoComplete="username" className={fieldCls} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm">Senha
          <input type="password" required autoComplete="current-password" className={fieldCls} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button disabled={busy} className={btnCls}>{busy ? "Entrando..." : "Entrar"}</button>
        <button type="button" className={linkCls} onClick={() => { setError(null); setStep("forgot"); }}>Esqueci minha senha</button>
      </form>
    </AuthShell>
  );
}
