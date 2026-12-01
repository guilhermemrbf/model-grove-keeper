import type { ReactNode } from "react";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm border border-border p-6">
        <h1 className="mb-6 text-center font-mono text-2xl font-bold tracking-widest">SPAM MODELOS</h1>
        {children}
      </div>
    </main>
  );
}

export const fieldCls =
  "w-full border border-border bg-background px-3 py-2 font-mono text-sm text-foreground outline-hidden focus:border-ring";
export const btnCls =
  "w-full border border-border bg-foreground px-3 py-2 text-sm font-semibold text-background hover:opacity-90 disabled:opacity-50";
export const linkCls = "text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground";
