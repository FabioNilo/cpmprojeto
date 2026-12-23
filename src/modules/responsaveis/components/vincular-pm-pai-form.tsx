"use client";

import { useActionState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { TextField } from "@/components/forms/text-field";
import { idleActionState } from "@/lib/actions/action-state";

import { vincularMilitarComoResponsavelAction } from "../actions/pm-pai-actions";

export function VincularPmPaiForm({
  militares,
}: {
  militares: Array<{ id: string; rotulo: string }>;
}) {
  const [state, formAction] = useActionState(
    vincularMilitarComoResponsavelAction,
    idleActionState,
  );
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <SelectField
          label="Militar (conta de serviço)"
          name="usuarioId"
          options={militares.map((m) => ({ label: m.rotulo, value: m.id }))}
          required
        />
        <TextField
          label="Matrícula geral do aluno"
          name="matriculaAluno"
          required
        />
        <TextField label="Parentesco" name="parentesco" placeholder="Pai, mãe..." />
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Vincular como responsável</SubmitButton>
        <ActionFeedback state={state} />
      </div>
    </form>
  );
}
