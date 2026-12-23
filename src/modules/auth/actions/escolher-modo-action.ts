"use server";

import { redirect } from "next/navigation";

import {
  actionError,
  type ActionState,
} from "@/lib/actions/action-state";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { aplicarEscolhaDeModo } from "@/modules/auth/services/escolha-modo-service";
import { requireSession } from "@/modules/auth/services/session-service";

const MENSAGENS = {
  MODO_INVALIDO: "Modo inválido.",
  CONTA_DE_UM_MODO: "Esta conta não possui dois modos de acesso.",
  SENHA_OBRIGATORIA: "Informe a senha para trocar de modo.",
  SENHA_INVALIDA: "Senha inválida.",
  BLOQUEADO: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
} as const;

export async function escolherModoAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  const senha = formData.get("senha");

  const resultado = await aplicarEscolhaDeModo({
    sessaoId: session.id,
    usuarioId: session.usuarioId,
    colegioId: session.colegioAtivoId,
    modoSolicitado: formData.get("modo"),
    senha: typeof senha === "string" && senha.length > 0 ? senha : undefined,
    metadata: await getRequestMetadata(),
  });

  if (!resultado.ok) {
    return actionError(MENSAGENS[resultado.motivo]);
  }

  redirect(resultado.modo === "RESPONSAVEL" ? "/meus-filhos" : "/dashboard");
}
