"use client";

import { useRef } from "react";

import { SubmitButton } from "@/components/forms/submit-button";

import { enviarOcorrenciaAction } from "../actions/ocorrencia-actions";

// Botao no topo da tela da comunicacao: no celular a pagina tem varias telas
// e o envio ficava no fim. Pede confirmacao porque o envio gera o numero
// oficial e nao se desfaz.
export function EnviarComunicacaoTopo({
  id,
  numAlunos,
}: {
  id: string;
  numAlunos: number;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        className="inline-flex h-10 w-full items-center justify-center rounded-md bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800 sm:w-auto"
        onClick={() => dialogo.current?.showModal()}
        type="button"
      >
        Enviar comunicação
      </button>
      <dialog
        aria-label="Confirmar envio da comunicação"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg p-0 shadow-xl backdrop:bg-black/40"
        ref={dialogo}
      >
        <form action={enviarOcorrenciaAction} className="space-y-4 p-5">
          <input name="id" type="hidden" value={id} />
          <h2 className="text-base font-semibold text-slate-950">
            Enviar esta comunicação?
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            O envio gera o número oficial e avisa
            {numAlunos === 1 ? " o responsável do aluno" : " os responsáveis dos alunos"}.
            Depois de enviada, a comunicação não volta a rascunho.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => dialogo.current?.close()}
              type="button"
            >
              Cancelar
            </button>
            <SubmitButton pendingLabel="Enviando...">Confirmar envio</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
