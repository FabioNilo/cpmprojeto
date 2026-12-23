"use client";

import { useActionState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { idleActionState } from "@/lib/actions/action-state";
import { escolherModoAction } from "@/modules/auth/actions/escolher-modo-action";

export function ModoForm({
  exigeSenha,
  modoAtual,
}: {
  exigeSenha: boolean;
  modoAtual: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    escolherModoAction,
    idleActionState,
  );

  return (
    <form action={formAction} className="space-y-4">
      {exigeSenha ? (
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-700">
            Confirme sua senha para trocar de modo
          </span>
          <input
            autoComplete="current-password"
            className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm"
            name="senha"
            required
            type="password"
          />
        </label>
      ) : null}
      <div className="grid gap-3">
        <button
          className="rounded-md border border-slate-300 bg-white p-4 text-left hover:bg-slate-50 disabled:opacity-60"
          disabled={pending || modoAtual === "SERVICO"}
          name="modo"
          type="submit"
          value="SERVICO"
        >
          <span className="block text-sm font-semibold text-slate-950">
            Entrar em serviço (militar)
          </span>
          <span className="block text-xs text-slate-600">
            Acesso às rotinas do colégio conforme o seu perfil.
          </span>
        </button>
        <button
          className="rounded-md border border-slate-300 bg-white p-4 text-left hover:bg-slate-50 disabled:opacity-60"
          disabled={pending || modoAtual === "RESPONSAVEL"}
          name="modo"
          type="submit"
          value="RESPONSAVEL"
        >
          <span className="block text-sm font-semibold text-slate-950">
            Entrar como responsável
          </span>
          <span className="block text-xs text-slate-600">
            Portal do responsável: apenas os seus filhos.
          </span>
        </button>
      </div>
      <ActionFeedback state={state} />
    </form>
  );
}
