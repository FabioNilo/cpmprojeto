"use client";

import { useActionState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { idleActionState } from "@/lib/actions/action-state";

import { criarDiaNaoLetivoAction } from "../actions/dia-nao-letivo-actions";

export function CriarDiaNaoLetivoForm() {
  const [state, formAction] = useActionState(
    criarDiaNaoLetivoAction,
    idleActionState,
  );

  return (
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <TextField label="Data" name="data" required type="date" />
      <TextField
        label="Motivo"
        name="motivo"
        placeholder="Ex.: Recesso, ponto facultativo"
        required
      />
      <div className="space-y-2">
        <SubmitButton pendingLabel="Salvando...">Cadastrar dia</SubmitButton>
        <ActionFeedback state={state} />
      </div>
    </form>
  );
}
