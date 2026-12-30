import { FormSection } from "@/components/forms/form-section";
import { AdminPage } from "@/components/layout/admin-page";
import { DataTable, type Column } from "@/components/ui/data-table";
import { CreateAnoLetivoForm } from "@/modules/anos-letivos/components/create-ano-letivo-form";
import { ToggleAnoLetivoForm } from "@/modules/anos-letivos/components/toggle-ano-letivo-form";
import { listAnosLetivos } from "@/modules/anos-letivos/queries/list-anos-letivos";
import { CriarDiaNaoLetivoForm } from "@/modules/dias-nao-letivos/components/criar-dia-nao-letivo-form";
import { RemoverDiaNaoLetivoForm } from "@/modules/dias-nao-letivos/components/remover-dia-nao-letivo-form";
import { listDiasNaoLetivos } from "@/modules/dias-nao-letivos/queries/list-dias-nao-letivos";
import { feriadosPadrao } from "@/modules/disciplina/services/dias-letivos";
import { anoBahia, formatarData } from "@/lib/datas";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

export const dynamic = "force-dynamic";

export default async function AnosLetivosPage() {
  const context = await requirePermission(PERMISSIONS.ANOS_LETIVOS_MANAGE);
  const [anosLetivos, diasNaoLetivos] = await Promise.all([
    listAnosLetivos(context.colegioId),
    listDiasNaoLetivos(context.colegioId),
  ]);
  const anoCorrente = anoBahia();
  const feriados = [anoCorrente, anoCorrente + 1].flatMap((a) =>
    [...feriadosPadrao(a).entries()].sort(([x], [y]) => x.localeCompare(y)),
  );
  const dataBR = (chave: string) => formatarData(`${chave}T12:00:00-03:00`);

  type AnoLetivoRow = (typeof anosLetivos)[number];
  const columns: Column<AnoLetivoRow>[] = [
    { header: "Ano", render: (ano) => ano.ano },
    {
      header: "Status",
      render: (ano) => (ano.ativo ? "Aberto" : "Encerrado"),
    },
    { header: "Turmas", render: (ano) => ano._count.turmas },
    { header: "Matrículas", render: (ano) => ano._count.matriculas },
    {
      header: "Ações",
      render: (ano) => <ToggleAnoLetivoForm ativo={ano.ativo} id={ano.id} />,
    },
  ];

  return (
    <AdminPage
      description="Anos letivos do colégio ativo. Um ano encerrado bloqueia novas matrículas naquele período, mas preserva o histórico."
      eyebrow={context.colegioNome}
      title="Anos letivos"
    >
      <FormSection
        description="Abre um ano letivo no colégio ativo. Se já existir, ele é reaberto."
        title="Novo ano letivo"
      >
        <CreateAnoLetivoForm />
      </FormSection>
      <DataTable
        columns={columns}
        emptyMessage="Nenhum ano letivo cadastrado no colégio ativo."
        getRowId={(ano) => ano.id}
        rows={anosLetivos}
      />

      <FormSection
        description="Dias sem aula além dos feriados nacionais (recesso, ponto facultativo, feriado local). Servem para contar os 5 dias letivos do afastamento cautelar."
        title="Dias não letivos"
      >
        <CriarDiaNaoLetivoForm />
      </FormSection>
      <DataTable
        columns={[
          { header: "Data", render: (d) => dataBR(d.chave) },
          { header: "Motivo", render: (d) => d.motivo },
          {
            header: "Ações",
            render: (d) => <RemoverDiaNaoLetivoForm id={d.id} />,
          },
        ]}
        emptyMessage="Nenhum dia não letivo cadastrado."
        getRowId={(d) => d.id}
        rows={diasNaoLetivos}
      />
      <details className="mt-4 rounded-md border border-slate-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-semibold text-navy-900">
          Feriados já considerados pelo sistema
        </summary>
        <ul className="mt-2 grid gap-1 text-slate-700 sm:grid-cols-2">
          {feriados.map(([chave, nome]) => (
            <li key={chave}>
              {dataBR(chave)} · {nome}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          Carnaval, Corpus Christi e outros pontos facultativos não entram
          sozinhos: cadastre-os acima quando não houver aula.
        </p>
      </details>
    </AdminPage>
  );
}
