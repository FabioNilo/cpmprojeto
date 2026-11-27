"use client";

import { useActionState, useState } from "react";

import { ActionFeedback } from "@/components/forms/action-feedback";
import { SubmitButton } from "@/components/forms/submit-button";
import { idleActionState } from "@/lib/actions/action-state";

import { informarAusenciaAction } from "../actions/ausencia-actions";
import { MAX_ANEXOS_AUSENCIA } from "../services/ausencia-rules";

const campo =
  "h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20";

export function InformarAusenciaForm({
  filhos,
  hoje,
}: {
  filhos: { id: string; nome: string }[];
  hoje: string; // AAAA-MM-DD (Bahia)
}) {
  const [state, action] = useActionState(informarAusenciaAction, idleActionState);
  const [tipo, setTipo] = useState<"FALTA" | "ATRASO">("FALTA");
  const [varios, setVarios] = useState(false);
  const [erroArquivo, setErroArquivo] = useState<string | null>(null);

  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Aluno</span>
        <select className={campo} defaultValue={filhos.length === 1 ? filhos[0].id : ""} name="alunoId" required>
          {filhos.length > 1 ? <option value="">Selecione</option> : null}
          {filhos.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">O que aconteceu</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["FALTA", "ATRASO"] as const).map((t) => (
            <label
              key={t}
              className={`flex h-11 items-center justify-center rounded-md border text-sm font-semibold ${
                tipo === t
                  ? "border-navy-900 bg-navy-900 text-white"
                  : "border-slate-300 bg-white text-slate-700"
              }`}
            >
              <input
                checked={tipo === t}
                className="sr-only"
                name="tipo"
                onChange={() => setTipo(t)}
                type="radio"
                value={t}
              />
              {t === "FALTA" ? "Falta" : "Atraso"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">
            {tipo === "FALTA" && varios ? "Primeiro dia" : "Dia"}
          </span>
          <input className={campo} defaultValue={hoje} name="dataInicio" required type="date" />
        </label>
        {tipo === "FALTA" && varios ? (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Último dia</span>
            <input className={campo} name="dataFim" required type="date" />
          </label>
        ) : null}
        {tipo === "ATRASO" ? (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Horário de chegada
            </span>
            <input className={campo} name="horaChegada" required type="time" />
          </label>
        ) : null}
      </div>
      {tipo === "FALTA" ? (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            checked={varios}
            className="h-4 w-4"
            onChange={(e) => setVarios(e.target.checked)}
            type="checkbox"
          />
          Foram vários dias (ex.: atestado de 3 dias)
        </label>
      ) : null}

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Motivo</span>
        <textarea
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20"
          maxLength={2000}
          minLength={10}
          name="motivo"
          placeholder="Explique o que aconteceu (ex.: consulta médica, doença, problema no transporte)."
          required
          rows={4}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">
          Atestado ou relatório (opcional, até {MAX_ANEXOS_AUSENCIA} arquivos de 10 MB)
        </span>
        <input
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="block w-full text-sm text-slate-700 file:mr-3 file:h-10 file:rounded-md file:border-0 file:bg-slate-200 file:px-3 file:text-sm file:font-semibold"
          multiple
          name="arquivos"
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            if (fs.length > MAX_ANEXOS_AUSENCIA) {
              setErroArquivo(`Escolha no máximo ${MAX_ANEXOS_AUSENCIA} arquivos.`);
              e.target.value = "";
            } else if (fs.some((f) => f.size > 10 * 1024 * 1024)) {
              setErroArquivo("Cada arquivo pode ter até 10 MB.");
              e.target.value = "";
            } else {
              setErroArquivo(null);
            }
          }}
          type="file"
        />
        {erroArquivo ? <span className="mt-1 block text-xs text-red-700">{erroArquivo}</span> : null}
      </label>

      <div className="space-y-2">
        <SubmitButton pendingLabel="Enviando...">Enviar para a escola</SubmitButton>
        <ActionFeedback state={state} />
      </div>
      <p className="text-xs text-slate-500">
        Depois de enviado, o aviso não pode ser alterado. A escola analisa e a
        resposta aparece no portal.
      </p>
    </form>
  );
}
