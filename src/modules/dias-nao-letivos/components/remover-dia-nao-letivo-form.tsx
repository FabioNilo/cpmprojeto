import { SubmitButton } from "@/components/forms/submit-button";

import { removerDiaNaoLetivoAction } from "../actions/dia-nao-letivo-actions";

export function RemoverDiaNaoLetivoForm({ id }: { id: string }) {
  return (
    <form action={removerDiaNaoLetivoAction}>
      <input name="id" type="hidden" value={id} />
      <SubmitButton variant="secondary">Remover</SubmitButton>
    </form>
  );
}
