"use client";

import { useActionState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextAreaField } from "@/components/forms/textarea-field";
import { idleActionState } from "@/lib/actions/action-state";

import { analisarAusenciaAction } from "../actions/ausencia-actions";

export function AnalisarAusenciaForm({ avisoId }: { avisoId: string }) {
  const [state, action] = useActionState(analisarAusenciaAction, idleActionState);
  return (
    <details className="rounded-md border border-slate-200 bg-white p-3">
      <summary className="cursor-pointer text-sm font-semibold text-navy-900">
        Analisar
      </summary>
      <form action={action} className="mt-3 space-y-3">
        <input name="avisoId" type="hidden" value={avisoId} />
        <SelectField
          label="Resultado"
          name="resultado"
          options={[
            { label: "Aceitar justificativa", value: "ACEITA" },
            { label: "Não aceitar", value: "NAO_ACEITA" },
          ]}
          required
        />
        <TextAreaField
          label="Parecer para o responsável (obrigatório se não aceitar)"
          name="parecer"
          placeholder="Ex.: Atestado recebido e conferido."
          rows={3}
        />
        <div className="space-y-2">
          <SubmitButton pendingLabel="Registrando...">Registrar análise</SubmitButton>
          <ActionFeedback state={state} />
        </div>
      </form>
    </details>
  );
}
