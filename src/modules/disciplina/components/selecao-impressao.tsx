"use client";

import { useState } from "react";

export type LinhaImpressao = {
  id: string;
  numero: string;
  aluno: string;
  turma: string;
  data: string;
  status: string;
  comunicante: string;
};

export function SelecaoImpressao({ linhas }: { linhas: LinhaImpressao[] }) {
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const todas = marcadas.size === linhas.length;

  function alternar(id: string) {
    setMarcadas((atual) => {
      const nova = new Set(atual);
      if (!nova.delete(id)) nova.add(id);
      return nova;
    });
  }

  return (
    <form
      action="/disciplina/ocorrencias/imprimir/pdf"
      method="post"
      target="_blank"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-800">
          <input
            checked={todas}
            className="h-5 w-5"
            onChange={() =>
              setMarcadas(new Set(todas ? [] : linhas.map((l) => l.id)))
            }
            type="checkbox"
          />
          Marcar todas ({linhas.length})
        </label>
        <button
          className="h-10 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white disabled:opacity-50"
          disabled={marcadas.size === 0}
          type="submit"
        >
          Gerar PDF ({marcadas.size})
        </button>
      </div>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
        {linhas.map((l) => (
          <li key={l.id}>
            <label className="flex cursor-pointer items-start gap-3 px-4 py-3 text-sm hover:bg-slate-50">
              <input
                checked={marcadas.has(l.id)}
                className="mt-0.5 h-5 w-5 shrink-0"
                name="processoId"
                onChange={() => alternar(l.id)}
                type="checkbox"
                value={l.id}
              />
              <span className="min-w-0">
                <span className="block font-semibold text-slate-900">
                  {l.aluno} · {l.turma}
                </span>
                <span className="block break-words text-slate-600">
                  {l.numero} · {l.data} · {l.status} · {l.comunicante}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </form>
  );
}
