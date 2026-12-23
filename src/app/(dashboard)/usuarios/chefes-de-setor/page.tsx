import { AdminPage } from "@/components/layout/admin-page";
import { FormSection } from "@/components/forms/form-section";
import { DataTable } from "@/components/ui/data-table";
import { listChefesDeSetor } from "@/modules/chefe-setor/queries/list-chefes-setor";
import {
  CreateChefeSetorForm,
  PermissoesChefeSetorForm,
  type PermissaoOpcao,
} from "@/modules/chefe-setor/components/chefe-setor-forms";
import { permissoesDelegaveis } from "@/modules/chefe-setor/services/chefe-setor-rules";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { listPermissoes } from "@/modules/rbac/queries/list-permissoes";
import { requirePermission } from "@/modules/rbac/services/rbac-service";
import { ToggleUsuarioForm } from "@/modules/usuarios/components/toggle-usuario-form";

export const dynamic = "force-dynamic";

export default async function ChefesDeSetorPage() {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const [chefes, catalogo] = await Promise.all([
    listChefesDeSetor(context.colegioId),
    listPermissoes(),
  ]);

  // Quem concede so enxerga o que ele mesmo possui (e que e delegavel).
  const delegaveis = new Set(
    permissoesDelegaveis(catalogo.map((p) => p.codigo)),
  );
  const nomes = new Map(catalogo.map((p) => [p.codigo, p.nome]));
  const opcoesDoAutor: PermissaoOpcao[] = catalogo
    .filter((p) => delegaveis.has(p.codigo) && context.permissoes.includes(p.codigo))
    .map((p) => ({ codigo: p.codigo, nome: p.nome }));

  return (
    <AdminPage
      description="Chefe de setor não tem permissões fixas: cada uma é cadastrada aqui. Sem nenhuma marcada, ele vê apenas o início. Você só concede o que você mesmo possui."
      eyebrow={context.colegioNome}
      title="Chefes de setor"
    >
      <FormSection
        description="Cria o usuário já com o setor e as permissões escolhidas."
        title="Novo chefe de setor"
      >
        <CreateChefeSetorForm opcoes={opcoesDoAutor} />
      </FormSection>
      <DataTable
        columns={[
          {
            header: "Nome",
            render: (c) =>
              c.usuario.posto ? `${c.usuario.posto} ${c.usuario.nome}` : c.usuario.nome,
          },
          { header: "Setor", render: (c) => c.setor ?? "-" },
          { header: "Login", render: (c) => c.usuario.username ?? "-" },
          {
            header: "Status",
            render: (c) => (c.usuario.ativo ? "Ativo" : "Inativo"),
          },
          {
            header: "Ações",
            render: (c) => {
              const opcoes: PermissaoOpcao[] = [
                ...opcoesDoAutor,
                ...c.permissoes
                  .filter((p) => !opcoesDoAutor.some((o) => o.codigo === p))
                  .map((p) => ({ codigo: p, nome: nomes.get(p) ?? p })),
              ];
              return (
                <div className="flex flex-col gap-2">
                  <ToggleUsuarioForm ativo={c.usuario.ativo} id={c.usuario.id} />
                  {c.usuario.id === context.usuarioId ? (
                    <p className="text-xs text-slate-500">
                      Você não altera as próprias permissões.
                    </p>
                  ) : (
                    <PermissoesChefeSetorForm
                      atuais={c.permissoes}
                      opcoes={opcoes}
                      setor={c.setor}
                      usuarioId={c.usuario.id}
                    />
                  )}
                </div>
              );
            },
          },
        ]}
        emptyMessage="Nenhum chefe de setor cadastrado neste colégio."
        getRowId={(c) => c.usuario.id}
        rows={chefes}
      />
    </AdminPage>
  );
}
