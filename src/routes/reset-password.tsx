import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, btnCls, fieldCls } from "@/components/sheet/AuthShell";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Redefinir senha — SPAM MODELOS" },
      { name: "description", content: "Redefinição de senha." },
      { property: "og:title", content: "Redefinir senha — SPAM MODELOS" },
      { property: "og:description", content: "Redefinição de senha." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPage,
});

function ResetPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
        const { data: f } = await supabase.auth.mfa.listFactors();
        setFactorId(f?.totp.find((x) => x.status === "verified")?.id ?? null);
        setNeedsCode(true);
      }
      setReady(true);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") void check();
    });
    void check();
    return () => sub.subscription.unsubscribe();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 10) return setError("A senha deve ter pelo menos 10 caracteres.");
    if (password !== confirm) return setError("As senhas não coincidem.");
    setBusy(true);
    if (needsCode && factorId) {
      const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (err) { setBusy(false); return setError("Código de verificação inválido."); }
    }
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) return setError("Não foi possível alterar a senha. Solicite um novo link.");
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <AuthShell>
      {!ready ? (
        <p className="text-sm text-muted-foreground">Abra esta página pelo link enviado ao seu e-mail.</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3">
          {error && <p role="alert" className="border border-destructive px-3 py-2 text-sm text-destructive">{error}</p>}
          <label className="block text-sm">Nova senha
            <input type="password" autoComplete="new-password" required className={fieldCls} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="block text-sm">Confirmar nova senha
            <input type="password" autoComplete="new-password" required className={fieldCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </label>
          {needsCode && (
            <label className="block text-sm">Código do autenticador
              <input inputMode="numeric" maxLength={6} required className={fieldCls} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
          )}
          <button disabled={busy} className={btnCls}>Salvar nova senha</button>
        </form>
      )}
    </AuthShell>
  );
}
