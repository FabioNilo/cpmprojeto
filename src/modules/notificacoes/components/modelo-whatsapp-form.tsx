"use client";

import { useActionState, useMemo, useState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SubmitButton } from "@/components/forms/submit-button";
import { idleActionState } from "@/lib/actions/action-state";

import { salvarModeloWhatsappAction } from "../actions/whatsapp-actions";
import {
  CAMPOS_MODELO_WHATSAPP,
  MODELO_WHATSAPP_PADRAO,
  montarMensagemWhatsapp,
} from "../services/whatsapp-rules";

const EXEMPLO = {
  responsavel: "Maria Souza",
  aluno: "João Souza",
  numero: "CPM-2026-0042",
  tipo: "disciplinar",
  data: "27/11/2026",
  resumo: "Uso de aparelho celular durante a aula, após advertência do professor.",
  link: "https://sistema.exemplo/meus-filhos/…",
  colegio: "CPM",
};

export function ModeloWhatsappForm({
  modeloAtual,
  colegioNome,
  podeEditar,
}: {
  modeloAtual: string | null;
  colegioNome: string;
  podeEditar: boolean;
}) {
  const [state, action] = useActionState(salvarModeloWhatsappAction, idleActionState);
  const [texto, setTexto] = useState(modeloAtual ?? MODELO_WHATSAPP_PADRAO);
  const previa = useMemo(
    () => montarMensagemWhatsapp(texto, { ...EXEMPLO, colegio: colegioNome }),
    [texto, colegioNome],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form action={action} className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            Modelo {modeloAtual ? "do colégio" : "(padrão do sistema)"}
          </span>
          <textarea
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20"
            disabled={!podeEditar}
            maxLength={2000}
            name="modelo"
            onChange={(e) => setTexto(e.target.value)}
            rows={10}
            value={texto}
          />
        </label>
        <ul className="grid grid-cols-1 gap-1 text-xs text-slate-600 sm:grid-cols-2">
          {CAMPOS_MODELO_WHATSAPP.map((c) => (
            <li key={c.campo}>
              <code className="rounded bg-slate-100 px-1">{c.campo}</code> {c.descricao}
            </li>
          ))}
        </ul>
        {podeEditar ? (
          <div className="flex flex-wrap items-center gap-2">
            <SubmitButton pendingLabel="Salvando...">Salvar modelo</SubmitButton>
            {modeloAtual ? (
              <button
                className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                name="restaurar"
                onClick={() => setTexto(MODELO_WHATSAPP_PADRAO)}
                type="submit"
                value="1"
              >
                Restaurar padrão
              </button>
            ) : null}
            <ActionFeedback state={state} />
          </div>
        ) : null}
      </form>
      <div>
        <p className="mb-1 text-sm font-medium text-slate-700">Prévia</p>
        <p className="whitespace-pre-wrap rounded-lg bg-emerald-50 p-3 text-sm text-slate-800">
          {previa}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Quem envia ainda pode ajustar o texto antes de abrir o WhatsApp. O
          resumo vem do relato da comunicação e também é editável no envio.
        </p>
      </div>
    </div>
  );
}
