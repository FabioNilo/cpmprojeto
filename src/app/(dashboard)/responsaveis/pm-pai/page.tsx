import { FormSection } from "@/components/forms/form-section";
import { AdminPage } from "@/components/layout/admin-page";
import { DataTable } from "@/components/ui/data-table";
import { prisma } from "@/db/prisma";
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";
import { VincularPmPaiForm } from "@/modules/responsaveis/components/vincular-pm-pai-form";

export const dynamic = "force-dynamic";

export default async function PmPaiPage() {
  const context = await requirePermission(PERMISSIONS.RESPONSAVEIS_MANAGE);

  const [militares, vinculados] = await Promise.all([
    prisma.usuario.findMany({
      where: {
        ativo: true,
        colegios: {
          some: {
            colegioId: context.colegioId,
            ativo: true,
            perfis: {
              some: {
                perfil: {
                  codigo: { notIn: [ROLE_CODES.RESPONSAVEL, ROLE_CODES.ADMINISTRADOR] },
                },
              },
            },
          },
        },
      },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, posto: true, username: true },
      take: 500,
    }),
    prisma.responsavel.findMany({
      where: {
        usuario: {
          colegios: {
            some: {
              colegioId: context.colegioId,
              perfis: {
                some: { perfil: { codigo: { not: ROLE_CODES.RESPONSAVEL } } },
              },
            },
          },
        },
      },
      select: {
        usuario: { select: { nome: true, posto: true, username: true } },
        alunos: { select: { aluno: { select: { nome: true } } } },
      },
    }),
  ]);

  return (
    <AdminPage
      description="Policial militar que trabalha na escola e é responsável por aluno usa a MESMA conta e escolhe, ao entrar, entre modo serviço e modo responsável. Em serviço, ele não atua em nada que envolva o próprio filho."
      eyebrow={context.colegioNome}
      title="Militares responsáveis (PM-pai)"
    >
      <FormSection
        description="Liga uma conta de serviço existente a um aluno. Nenhuma credencial nova é criada."
        title="Vincular militar como responsável"
      >
        <VincularPmPaiForm
          militares={militares.map((m) => ({
            id: m.id,
            rotulo: `${m.posto ? `${m.posto} ` : ""}${m.nome} (${m.username ?? "-"})`,
          }))}
        />
      </FormSection>
      <DataTable
        columns={[
          {
            header: "Militar",
            render: (r) =>
              `${r.usuario.posto ? `${r.usuario.posto} ` : ""}${r.usuario.nome}`,
          },
          { header: "Login", render: (r) => r.usuario.username ?? "-" },
          {
            header: "Filhos",
            render: (r) => r.alunos.map((a) => a.aluno.nome).join(", "),
          },
        ]}
        emptyMessage="Nenhum militar vinculado como responsável."
        getRowId={(r) => r.usuario.username ?? r.usuario.nome}
        rows={vinculados}
      />
    </AdminPage>
  );
}
