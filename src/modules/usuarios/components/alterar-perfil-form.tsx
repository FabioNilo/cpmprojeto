"use client";

import { useActionState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SelectField } from "@/components/forms/select-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { idleActionState } from "@/lib/actions/action-state";

import { alterarPerfilUsuarioAction } from "../actions/usuario-actions";

type AlterarPerfilFormProps = {
  id: string;
  perfilId?: number;
  perfis: Array<{ id: number; nome: string }>;
};

export function AlterarPerfilForm({
  id,
  perfilId,
  perfis,
}: AlterarPerfilFormProps) {
  const [state, formAction] = useActionState(
    alterarPerfilUsuarioAction,
    idleActionState,
  );

  return (
    <form action={formAction} className="w-80 space-y-2">
      <input name="id" type="hidden" value={id} />
      <SelectField
        defaultValue={perfilId ? String(perfilId) : undefined}
        label="Perfil no colégio ativo"
        name="perfilId"
        options={perfis.map((perfil) => ({
          label: perfil.nome,
          value: String(perfil.id),
        }))}
        required
      />
      <SubmitButton pendingLabel="Alterando..." variant="secondary">
        Alterar perfil
      </SubmitButton>
      <ActionFeedback state={state} />
    </form>
  );
}
