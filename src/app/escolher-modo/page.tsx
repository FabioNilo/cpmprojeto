import { redirect } from "next/navigation";

import { logoutAction } from "@/modules/auth/actions/logout-action";
import { resolverModo } from "@/modules/auth/services/modo-acesso";
import { requireSession } from "@/modules/auth/services/session-service";
import { prisma } from "@/db/prisma";

import { ModoForm } from "./modo-form";

export const dynamic = "force-dynamic";

// Fora dos grupos (dashboard)/(portal): nao usa getTenantContext, que manda
// quem ainda nao escolheu o modo exatamente para ca.
export default async function EscolherModoPage() {
  const session = await requireSession();
  const vinculo = await prisma.usuarioColegio.findUnique({
    where: {
      usuarioId_colegioId: {
        usuarioId: session.usuarioId,
        colegioId: session.colegioAtivoId,
      },
    },
    select: {
      usuario: { select: { nome: true, responsavel: { select: { id: true } } } },
      perfis: { select: { perfil: { select: { codigo: true } } } },
    },
  });

  if (!vinculo) redirect("/login");

  const resolucao = resolverModo({
    perfis: vinculo.perfis.map((p) => p.perfil.codigo),
    temRegistroResponsavel: vinculo.usuario.responsavel !== null,
    modoSessao: session.modo,
  });

  if (resolucao.modosDisponiveis.length < 2) {
    redirect("/dashboard");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-5">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 shadow">
        <p className="text-sm font-semibold uppercase text-gold-600">
          Como deseja entrar?
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-950">
          {vinculo.usuario.nome}
        </h1>
        <p className="mb-5 mt-1 text-sm text-slate-600">
          Você tem acesso como militar e como responsável. Os dois modos nunca
          se misturam: ao trocar, será pedida a senha novamente.
        </p>
        <ModoForm exigeSenha={session.modo !== null} modoAtual={session.modo} />
        <form action={logoutAction} className="mt-5 text-right">
          <button className="text-sm text-slate-500 underline" type="submit">
            Sair
          </button>
        </form>
      </div>
    </main>
  );
}
