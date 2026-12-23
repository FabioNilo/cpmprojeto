import { redirect } from "next/navigation";

import { Brasao } from "@/components/layout/brasao";
import { destinoAposLogin } from "@/modules/auth/services/destino-login";
import {
  MENSAGEM_SESSAO_EXPIRADA,
  MOTIVO_SESSAO_EXPIRADA,
} from "@/modules/auth/services/sessao-regras";
import { getCurrentSession } from "@/modules/auth/services/session-service";

import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const session = await getCurrentSession();
  const { reset, next, motivo } = await searchParams;
  const destino = destinoAposLogin(typeof next === "string" ? next : null);

  if (session) {
    redirect(destino);
  }

  const senhaRedefinida = reset === "ok";
  const sessaoExpirada = motivo === MOTIVO_SESSAO_EXPIRADA;

  return (
    <main className="relative min-h-screen overflow-hidden bg-navy-950">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(7,17,31,0.96),rgba(7,17,31,0.84),rgba(7,17,31,0.54)),url('/login-background.svg')] bg-cover bg-center"
      />
      <section className="relative z-10 grid min-h-screen place-items-center px-5 py-5 sm:py-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:px-14">
        <div className="hidden max-w-2xl justify-self-start text-white lg:block">
          <Brasao className="mb-8 h-56 w-56" />
          <p className="text-sm font-semibold uppercase text-gold-500">
            Colégios da Polícia Militar
          </p>
          <h1 className="mt-4 text-5xl font-semibold leading-tight">
            Sistema Disciplinar CPM
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-200">
            Registro administrativo disciplinar com foco em integridade,
            rastreabilidade, segurança e fidelidade ao regulamento.
          </p>
        </div>

        <div className="w-full max-w-md">
          <Brasao className="mx-auto mb-4 h-28 w-28 sm:h-36 sm:w-36 lg:hidden" />
          <div className="rounded-lg border border-white/15 bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 sm:mb-7">
              <p className="text-sm font-semibold uppercase text-gold-600">
                Acesso restrito
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-slate-950">
                Entrar no sistema
              </h2>
            </div>
            {sessaoExpirada ? (
              <p
                className="mb-5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900"
                role="alert"
              >
                {MENSAGEM_SESSAO_EXPIRADA}
              </p>
            ) : null}
            {senhaRedefinida ? (
              <p className="mb-5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                Senha redefinida. Entre com a nova senha.
              </p>
            ) : null}
            <LoginForm next={destino === "/dashboard" ? undefined : destino} />
          </div>
        </div>
      </section>
    </main>
  );
}
