import Link from "next/link";

import { logoutAction } from "@/modules/auth/actions/logout-action";
import { RelogioSessao } from "@/modules/auth/components/relogio-sessao";
import { rotuloModo } from "@/modules/auth/services/modo-acesso";
import type { TenantContext } from "@/modules/tenancy/services/tenant-context";

// Faixa fixa no topo de toda tela autenticada (painel e portal): quem esta
// logado, em qual perfil e colegio, quanto falta da sessao e o botao Sair.
export function FaixaUsuario({
  context,
  rotulo,
}: {
  context: TenantContext;
  // Texto fixo no lugar do perfil (ex.: "Responsável").
  rotulo?: string;
}) {
  const doisModos = context.modosDisponiveis.length > 1;
  // Conta dupla (PM-pai): mostra o modo da sessao, nunca um texto fixo.
  const perfil = doisModos
    ? rotuloModo(context.modo)
    : (rotulo ?? (context.perfisNomes.join(" · ") || "Sem perfil"));
  const nome = [context.usuarioPosto, context.usuarioNome]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="sticky top-0 z-40 border-b border-white/10 bg-navy-950 pt-[env(safe-area-inset-top)] text-white print:hidden"
      data-testid="faixa-usuario"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 md:px-5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">{nome}</p>
          <p className="truncate text-xs leading-tight text-slate-300">
            {perfil} · {context.colegioNome}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {doisModos ? (
            <Link
              className="inline-flex h-10 items-center rounded-md px-2 text-xs font-semibold text-gold-500 underline"
              href="/escolher-modo"
            >
              Trocar de modo
            </Link>
          ) : null}
          <RelogioSessao
            agoraServidor={new Date().toISOString()}
            fimEm={context.sessaoFimEm}
          />
          <form action={logoutAction}>
            <button
              className="h-10 rounded-md border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20"
              type="submit"
            >
              Sair
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
