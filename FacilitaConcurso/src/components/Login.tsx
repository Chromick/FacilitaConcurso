"use client";

import { useState } from "react";
import { login, register, type AuthUser } from "@/lib/auth";

const inputClass =
  "w-full rounded-xl border border-[#d7eae6] bg-white px-3.5 py-3 text-base text-[#14213D] outline-none placeholder:text-slate-400 focus:border-[#0E7C66] focus:ring-2 focus:ring-[#0E7C66]/20";
const labelClass = "mb-1.5 block text-sm font-medium text-[#14213D]";

function LogoMark({ className = "h-14 w-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="login-lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1aa88a" />
          <stop offset="100%" stopColor="#0E7C66" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#login-lg)" />
      <path d="M18 22c6-2 10-2 14 1v18c-4-2-8-2-14 0V22Z" fill="rgba(255,255,255,0.92)" />
      <path d="M46 22c-6-2-10-2-14 1v18c4-2 8-2 14 0V22Z" fill="rgba(255,255,255,0.78)" />
      <path d="M24 33l5 5 10-12" stroke="#0E7C66" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M44 18l3-1 1-3 1 3 3 1-3 1-1 3-1-3-3-1Z" fill="#FFC53D" />
    </svg>
  );
}

export default function Login({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => void }) {
  const [mode, setMode] = useState<"entrar" | "criar">("entrar");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = mode === "criar" ? await register(name, email, password) : await login(email, password);
      if ("error" in result) {
        setError(result.error);
      } else {
        onAuthenticated(result.user);
      }
    } catch {
      setError("Algo deu errado por aqui. Tenta de novo em instantes.");
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: "entrar" | "criar") {
    setMode(next);
    setError(null);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E6F4F1] px-4 py-8 text-[#14213D]">
      <main className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoMark />
          <p className="mt-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#0E7C66]">
            Seu concurso, mais perto.
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">
            Facilita <span className="text-[#0E7C66]">Concursos</span>
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Estude pelo edital, pratique com provas anteriores e acompanhe seu progresso no seu ritmo.
          </p>
        </div>

        <section className="rounded-3xl border border-[#d7eae6] bg-white p-6 shadow-sm sm:p-7" aria-label="Acesso à conta">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-[#E6F4F1] p-1" role="tablist" aria-label="Entrar ou criar conta">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "entrar"}
              onClick={() => switchMode("entrar")}
              className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                mode === "entrar" ? "bg-[#0E7C66] text-white shadow-sm" : "text-[#14213D] hover:bg-white/70"
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "criar"}
              onClick={() => switchMode("criar")}
              className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${
                mode === "criar" ? "bg-[#0E7C66] text-white shadow-sm" : "text-[#14213D] hover:bg-white/70"
              }`}
            >
              Criar conta
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            {mode === "criar" && (
              <div className="mb-4">
                <label htmlFor="login-name" className={labelClass}>
                  Seu nome
                </label>
                <input
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Como a gente te chama?"
                  className={inputClass}
                />
              </div>
            )}

            <div className="mb-4">
              <label htmlFor="login-email" className={labelClass}>
                E-mail
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                className={inputClass}
              />
            </div>

            <div className="mb-5">
              <label htmlFor="login-password" className={labelClass}>
                Senha
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "criar" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "criar" ? "Pelo menos 6 caracteres" : "Sua senha"}
                  className={`${inputClass} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-2 my-auto h-fit rounded-full px-2.5 py-1 text-xs font-semibold text-[#0E7C66] hover:bg-[#E6F4F1]"
                >
                  {showPassword ? "Ocultar" : "Mostrar"}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="mb-4 rounded-xl border border-[#ffc9c0] bg-[#fff0ec] px-3.5 py-2.5 text-sm text-[#b23a26]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#0E7C66] px-5 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-[#0a6654] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? "Um instante…" : mode === "criar" ? "Criar minha conta" : "Entrar e estudar"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs leading-relaxed text-slate-500">
            Sua conta e seus dados ficam neste aparelho por enquanto — sem sincronização e sem
            recuperação de senha ainda. Guarde bem a sua senha.
          </p>
        </section>
      </main>
    </div>
  );
}
