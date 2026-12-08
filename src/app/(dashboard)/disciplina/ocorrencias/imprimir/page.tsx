import Link from "next/link";

import { AdminPage } from "@/components/layout/admin-page";
import { SelecaoImpressao } from "@/modules/disciplina/components/selecao-impressao";
import { STATUS_OCORRENCIA } from "@/modules/disciplina/constants";
import {
  LIMITE_LOTE,
  listarParaImpressao,
} from "@/modules/disciplina/queries/comunicacoes-impressao";
import { escopoOcorrencia } from "@/modules/disciplina/services/escopo-acesso";
import { ROTULO_STATUS_OCORRENCIA } from "@/modules/disciplina/services/painel-gestao-rules";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requireAnyPermission } from "@/modules/rbac/services/rbac-service";
import { listTurmasAtivasOptions } from "@/modules/turmas/queries/list-turmas-options";
import {
  salasDistintas,
  seriesDistintas,
} from "@/modules/turmas/services/turma-nome";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

const CAMPO = "h-10 rounded-md border border-slate-300 bg-white px-3 text-sm";

// Dia AAAA-MM-DD no horario de Brasilia; valor invalido e ignorado.
function dia(valor: string | undefined): Date | undefined {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined;
  const data = new Date(`${valor}T00:00:00-03:00`);
  return Number.isNaN(data.getTime()) ? undefined : data;
}

export default async function ImprimirComunicacoesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const context = await requireAnyPermission([
    PERMISSIONS.OCORRENCIAS_READ_OWN,
    PERMISSIONS.OCORRENCIAS_READ_SCHOOL,
  ]);
  const params = await searchParams;
  const texto = (chave: string) => {
    const v = params[chave];
    return typeof v === "string" && v ? v : undefined;
  };
  const de = texto("de");
  const ate = texto("ate");
  const serie = texto("serie");
  const sala = texto("sala");
  const status = STATUS_OCORRENCIA.find((s) => s === texto("status"));
  const fim = dia(ate);

  const [turmas, processos] = await Promise.all([
    listTurmasAtivasOptions(context.colegioId),
    listarParaImpressao(escopoOcorrencia(context), context.colegioId, {
      status,
      serie,
      sala,
      inicio: dia(de),
      fimExclusivo: fim ? new Date(fim.getTime() + 86_400_000) : undefined,
    }),
  ]);
  const nomes = turmas.map((t) => t.nome);

  const formatarData = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Bahia",
  });
  const linhas = processos.slice(0, LIMITE_LOTE).map((p) => ({
    id: p.id,
    numero: p.numeroProcesso ?? "",
    aluno: p.aluno.nome,
    turma: p.aluno.matriculas[0]?.turma.nome ?? "sem turma",
    data: formatarData.format(p.ocorrencia.dataOcorrencia),
    status: ROTULO_STATUS_OCORRENCIA[p.ocorrencia.status],
    comunicante: p.ocorrencia.comunicante.nome,
  }));

  return (
    <AdminPage
      description="Marque as comunicações e gere um único PDF, com uma folha por aluno. Imprima em papel A4, orientação paisagem."
      eyebrow="Disciplina"
      title="Imprimir comunicações"
    >
      <p className="mb-4 text-sm">
        <Link
          className="font-semibold text-navy-800 hover:underline"
          href="/disciplina/ocorrencias"
        >
          Voltar para a lista
        </Link>
      </p>
      <form
        className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4"
        method="get"
      >
        <label className="block text-xs font-medium text-slate-500">
          <span className="mb-1 block">Fato de</span>
          <input className={CAMPO} defaultValue={de} name="de" type="date" />
        </label>
        <label className="block text-xs font-medium text-slate-500">
          <span className="mb-1 block">Até</span>
          <input className={CAMPO} defaultValue={ate} name="ate" type="date" />
        </label>
        <label className="block text-xs font-medium text-slate-500">
          <span className="mb-1 block">Turma</span>
          <select className={CAMPO} defaultValue={serie ?? ""} name="serie">
            <option value="">Todas</option>
            {seriesDistintas(nomes).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-500">
          <span className="mb-1 block">Sala</span>
          <select className={CAMPO} defaultValue={sala ?? ""} name="sala">
            <option value="">Todas</option>
            {salasDistintas(nomes).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-500">
          <span className="mb-1 block">Situação</span>
          <select className={CAMPO} defaultValue={status ?? ""} name="status">
            <option value="">Todas, menos arquivadas</option>
            {STATUS_OCORRENCIA.filter((s) => s !== "RASCUNHO").map((s) => (
              <option key={s} value={s}>
                {ROTULO_STATUS_OCORRENCIA[s]}
              </option>
            ))}
          </select>
        </label>
        <button
          className="h-10 rounded-md bg-navy-900 px-4 text-sm font-semibold text-white"
          type="submit"
        >
          Filtrar
        </button>
      </form>

      {processos.length > LIMITE_LOTE ? (
        <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Mostrando as {LIMITE_LOTE} mais recentes. Use os filtros para chegar
          às demais.
        </p>
      ) : null}

      {linhas.length > 0 ? (
        // A chave zera a selecao quando o filtro muda.
        <SelecaoImpressao key={linhas.map((l) => l.id).join()} linhas={linhas} />
      ) : (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
          Nenhuma comunicação enviada com esses filtros.
        </p>
      )}
    </AdminPage>
  );
}
