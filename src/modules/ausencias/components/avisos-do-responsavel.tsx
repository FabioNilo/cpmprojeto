import Link from "next/link";

import type { listAvisosDoResponsavel } from "../queries/ausencias";
import {
  descreverPeriodo,
  rotuloStatusAusencia,
  rotuloTipoAusencia,
} from "../services/ausencia-rules";

type Aviso = Awaited<ReturnType<typeof listAvisosDoResponsavel>>[number];

const COR_STATUS: Record<Aviso["status"], string> = {
  PENDENTE: "bg-slate-100 text-slate-700",
  ACEITA: "bg-emerald-100 text-emerald-800",
  NAO_ACEITA: "bg-red-100 text-red-800",
};

export function AvisosDoResponsavel({
  avisos,
  podeInformar,
}: {
  avisos: Aviso[];
  podeInformar: boolean;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">Faltas e atrasos</h2>
        {podeInformar ? (
          <Link
            className="inline-flex h-10 items-center rounded-md bg-navy-900 px-4 text-sm font-semibold text-white"
            href="/meus-filhos/ausencias/nova"
          >
            Informar falta ou atraso
          </Link>
        ) : null}
      </div>
      {avisos.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">
          Nenhum aviso enviado.
        </p>
      ) : (
        <ul className="space-y-2">
          {avisos.map((a) => (
            <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">
                  {rotuloTipoAusencia(a.tipo)} · {a.aluno.nome}
                </p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COR_STATUS[a.status]}`}>
                  {rotuloStatusAusencia(a.status)}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{descreverPeriodo(a)}</p>
              <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-slate-700">
                {a.motivo}
              </p>
              {a.anexos.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {a.anexos.map((x) => (
                    <li key={x.id}>
                      <a
                        className="text-xs font-semibold text-navy-900 underline"
                        href={`/meus-filhos/anexos/${x.id}`}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {x.nomeArquivo}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
              {a.parecer ? (
                <p className="mt-2 rounded-md bg-slate-50 p-2 text-sm text-slate-700">
                  <span className="font-semibold">Escola:</span> {a.parecer}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
