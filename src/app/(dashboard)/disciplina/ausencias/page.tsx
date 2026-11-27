import Link from "next/link";

import { AdminPage } from "@/components/layout/admin-page";
import { AnalisarAusenciaForm } from "@/modules/ausencias/components/analisar-ausencia-form";
import { listAvisosEscola } from "@/modules/ausencias/queries/ausencias";
import {
  descreverPeriodo,
  rotuloStatusAusencia,
  rotuloTipoAusencia,
} from "@/modules/ausencias/services/ausencia-rules";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

export const dynamic = "force-dynamic";

function dataHora(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Bahia",
  }).format(d);
}

const COR_STATUS = {
  PENDENTE: "bg-amber-100 text-amber-900",
  ACEITA: "bg-emerald-100 text-emerald-800",
  NAO_ACEITA: "bg-red-100 text-red-800",
} as const;

export default async function AusenciasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const context = await requirePermission(PERMISSIONS.AUSENCIAS_READ);
  const podeAnalisar = context.permissoes.includes(PERMISSIONS.AUSENCIAS_ANALISAR);
  const sp = await searchParams;
  const status = sp.status === "todos" ? "TODOS" : "PENDENTE";
  const busca = typeof sp.q === "string" ? sp.q : "";
  const avisos = await listAvisosEscola(context.colegioId, { status, busca });

  const aba = (valor: "pendentes" | "todos", rotulo: string) => {
    const ativo = (valor === "todos") === (status === "TODOS");
    const params = new URLSearchParams();
    if (valor === "todos") params.set("status", "todos");
    if (busca) params.set("q", busca);
    const qs = params.toString();
    return (
      <Link
        className={`inline-flex h-10 items-center rounded-md px-4 text-sm font-semibold ${
          ativo ? "bg-navy-900 text-white" : "border border-slate-300 bg-white text-slate-700"
        }`}
        href={`/disciplina/ausencias${qs ? `?${qs}` : ""}`}
      >
        {rotulo}
      </Link>
    );
  };

  return (
    <AdminPage
      description="Faltas e atrasos informados pelos responsáveis no portal, com motivo e anexos. Aceitar ou não aceitar não gera comunicação disciplinar nem mexe em pontos; o responsável vê a resposta no portal."
      eyebrow="Disciplina"
      title="Faltas e atrasos informados"
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {aba("pendentes", "Pendentes")}
        {aba("todos", "Todos")}
        <form className="flex gap-2" method="get">
          {status === "TODOS" ? <input name="status" type="hidden" value="todos" /> : null}
          <input
            className="h-10 rounded-md border border-slate-300 px-3 text-sm"
            defaultValue={busca}
            name="q"
            placeholder="Nome do aluno"
          />
          <button className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700" type="submit">
            Buscar
          </button>
        </form>
      </div>

      {avisos.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
          {status === "PENDENTE" ? "Nenhum aviso pendente." : "Nenhum aviso encontrado."}
        </p>
      ) : (
        <ul className="space-y-3">
          {avisos.map((a) => {
            const turma = a.aluno.matriculas[0]?.turma.nome;
            return (
              <li key={a.id} className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {rotuloTipoAusencia(a.tipo)} · {a.aluno.nome}
                    </p>
                    <p className="text-xs text-slate-500">
                      {turma ? `Turma ${turma} · ` : ""}
                      {descreverPeriodo(a)} · informado por{" "}
                      {a.responsavel.usuario.nome}
                      {a.responsavel.telefone ? ` (${a.responsavel.telefone})` : ""} em{" "}
                      {dataHora(a.criadoEm)}
                    </p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COR_STATUS[a.status]}`}>
                    {rotuloStatusAusencia(a.status)}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{a.motivo}</p>
                {a.anexos.length > 0 ? (
                  <ul className="mt-2 flex flex-wrap gap-3">
                    {a.anexos.map((x) => (
                      <li key={x.id}>
                        <a
                          className="text-sm font-semibold text-navy-900 underline"
                          href={`/disciplina/anexos/${x.id}`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {x.nomeArquivo}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">Sem anexos.</p>
                )}
                {a.analisadoEm ? (
                  <p className="mt-2 rounded-md bg-slate-50 p-2 text-sm text-slate-700">
                    {rotuloStatusAusencia(a.status)} em {dataHora(a.analisadoEm)}
                    {a.analisadoPor ? ` por ${a.analisadoPor.nome}` : ""}
                    {a.parecer ? ` — ${a.parecer}` : ""}
                  </p>
                ) : podeAnalisar ? (
                  <div className="mt-3">
                    <AnalisarAusenciaForm avisoId={a.id} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </AdminPage>
  );
}
