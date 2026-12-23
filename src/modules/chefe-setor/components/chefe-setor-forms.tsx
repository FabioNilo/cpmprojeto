"use client";

import { useActionState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { idleActionState } from "@/lib/actions/action-state";

import {
  atualizarPermissoesChefeSetorAction,
  createChefeSetorAction,
} from "../actions/chefe-setor-actions";

export type PermissaoOpcao = { codigo: string; nome: string };

function ListaPermissoes({
  opcoes,
  marcadas,
}: {
  opcoes: PermissaoOpcao[];
  marcadas: string[];
}) {
  const selecionadas = new Set(marcadas);
  return (
    <ul className="grid gap-2 md:grid-cols-2">
      {opcoes.map((p) => (
        <li key={p.codigo}>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
              defaultChecked={selecionadas.has(p.codigo)}
              name="permissoes"
              type="checkbox"
              value={p.codigo}
            />
            <span>
              <span className="font-medium">{p.codigo}</span>
              <span className="block text-xs text-slate-500">{p.nome}</span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export function CreateChefeSetorForm({
  opcoes,
}: {
  opcoes: PermissaoOpcao[];
}) {
  const [state, formAction] = useActionState(
    createChefeSetorAction,
    idleActionState,
  );
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextField label="Nome" name="nome" required />
        <TextField label="Posto/graduação" name="posto" />
        <TextField
          label="Setor"
          name="setor"
          placeholder="Ex.: Secretaria, Saúde, Almoxarifado"
          required
        />
        <TextField label="Usuário (login)" name="username" required />
        <TextField label="Email" name="email" type="email" />
        <TextField label="CPF" name="cpf" placeholder="11 dígitos" />
        <TextField
          label="Senha inicial"
          name="password"
          placeholder="Mínimo 8 caracteres"
          required
          type="password"
        />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-navy-900">
          Permissões (sem nenhuma marcada, vê apenas o início)
        </legend>
        <ListaPermissoes marcadas={[]} opcoes={opcoes} />
      </fieldset>
      <div className="flex items-center gap-3">
        <SubmitButton>Criar chefe de setor</SubmitButton>
        <ActionFeedback state={state} />
      </div>
    </form>
  );
}

export function PermissoesChefeSetorForm({
  usuarioId,
  setor,
  atuais,
  opcoes,
}: {
  usuarioId: string;
  setor: string | null;
  atuais: string[];
  opcoes: PermissaoOpcao[];
}) {
  const [state, formAction] = useActionState(
    atualizarPermissoesChefeSetorAction,
    idleActionState,
  );
  return (
    <details className="rounded-md border border-slate-200 bg-slate-50 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-navy-900">
        Permissões ({atuais.length})
      </summary>
      <form action={formAction} className="mt-3 space-y-3">
        <input name="usuarioId" type="hidden" value={usuarioId} />
        <TextField
          defaultValue={setor ?? ""}
          label="Setor"
          name="setor"
          required
        />
        <ListaPermissoes marcadas={atuais} opcoes={opcoes} />
        <div className="space-y-2">
          <SubmitButton pendingLabel="Salvando...">Salvar</SubmitButton>
          <ActionFeedback state={state} />
        </div>
      </form>
    </details>
  );
}
