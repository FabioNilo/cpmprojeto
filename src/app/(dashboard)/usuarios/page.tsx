import Link from "next/link";

import { AdminPage } from "@/components/layout/admin-page";
import { FormSection } from "@/components/forms/form-section";
import { DataTable } from "@/components/ui/data-table";
import { formatarDataHora } from "@/lib/datas";
import { GerarLinkTemporarioForm } from "@/modules/auth/components/gerar-link-temporario-form";
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { listSolicitacoesSenhaEquipe } from "@/modules/responsaveis/queries/list-solicitacoes-senha";
import { listPerfisAtivos } from "@/modules/rbac/queries/list-perfis";
import { requirePermission } from "@/modules/rbac/services/rbac-service";
import { CreateUsuarioForm } from "@/modules/usuarios/components/create-usuario-form";
import { AlterarPerfilForm } from "@/modules/usuarios/components/alterar-perfil-form";
import { ToggleUsuarioForm } from "@/modules/usuarios/components/toggle-usuario-form";
import { UpdateUsuarioForm } from "@/modules/usuarios/components/update-usuario-form";
import { listUsuariosByColegio } from "@/modules/usuarios/queries/list-usuarios";

export const dynamic = "force-dynamic";

export default async function UsuariosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const { q, page } = await searchParams;
  const isAdministrador = context.perfis.includes(ROLE_CODES.ADMINISTRADOR);
  const [resultado, perfis, solicitacoesPendentes] = await Promise.all([
    listUsuariosByColegio(context.colegioId, isAdministrador, {
      page: page ? Number(page) : 1,
      termo: q,
    }),
    listPerfisAtivos(isAdministrador),
    listSolicitacoesSenhaEquipe(context.colegioId, isAdministrador),
  ]);

  const usuarios = resultado.linhas;
  const linkPagina = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    sp.set("page", String(p));
    return `/usuarios?${sp.toString()}`;
  };

  return (
    <AdminPage
      description="Usuários vinculados ao colégio ativo. O perfil é sempre avaliado dentro deste contexto de colégio."
      eyebrow={context.colegioNome}
      title="Usuários"
    >
      {solicitacoesPendentes.length > 0 ? (
        <section className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <h2 className="text-sm font-semibold text-amber-900">
            Solicitações de nova senha ({solicitacoesPendentes.length})
          </h2>
          <p className="mb-3 text-xs text-amber-800">
            Gere um link temporário e envie à própria pessoa por WhatsApp ou
            outro contato direto. O pedido é marcado como atendido ao gerar.
          </p>
          <ul className="space-y-2">
            {solicitacoesPendentes.map((s) => (
              <li
                key={s.id}
                className="rounded-md border border-amber-200 bg-white p-3"
              >
                <p className="text-sm font-semibold text-slate-900">
                  {s.usuario.posto
                    ? `${s.usuario.posto} ${s.usuario.nome}`
                    : s.usuario.nome}{" "}
                  <span className="font-normal text-slate-500">
                    ({s.usuario.username})
                  </span>
                </p>
                <p className="text-xs text-slate-500">
                  Solicitado em{" "}
                  {formatarDataHora(s.criadoEm)}
                </p>
                <div className="mt-2">
                  <GerarLinkTemporarioForm
                    origem="EQUIPE"
                    usuarioId={s.usuario.id}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <FormSection
        description="Cria usuário interno e vincula um perfil ao colégio ativo."
        title="Novo usuário"
      >
        <CreateUsuarioForm perfis={perfis} />
      </FormSection>
      <form action="/usuarios" className="mb-3 flex gap-2" method="get">
        <input
          className="h-10 w-full max-w-sm rounded-md border border-slate-300 px-3 text-sm"
          defaultValue={q ?? ""}
          name="q"
          placeholder="Buscar por nome ou usuário"
          type="search"
        />
        <button
          className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
          type="submit"
        >
          Buscar
        </button>
      </form>
      <p className="mb-2 text-sm text-slate-600">
        {resultado.total} usuário(s) · página {resultado.page} de{" "}
        {resultado.totalPaginas}
      </p>
      <DataTable
        columns={[
          {
            header: "Nome",
            render: (usuario) =>
              usuario.posto ? `${usuario.posto} ${usuario.nome}` : usuario.nome,
          },
          {
            header: "Login",
            render: (usuario) =>
              usuario.username ?? usuario.email ?? usuario.cpf,
          },
          {
            header: "Perfis",
            render: (usuario) =>
              usuario.colegios[0]?.perfis
                .map((usuarioPerfil) => usuarioPerfil.perfil.nome)
                .join(", ") || "-",
          },
          {
            header: "Status",
            render: (usuario) => (usuario.ativo ? "Ativo" : "Inativo"),
          },
          {
            header: "Ações",
            render: (usuario) => (
              <div className="flex flex-col gap-2">
                <AlterarPerfilForm
                  id={usuario.id}
                  perfilId={usuario.colegios[0]?.perfis[0]?.perfilId}
                  perfis={perfis}
                />
                <ToggleUsuarioForm ativo={usuario.ativo} id={usuario.id} />
                {usuario.ativo ? (
                  <GerarLinkTemporarioForm
                    origem="EQUIPE"
                    usuarioId={usuario.id}
                  />
                ) : null}
                <UpdateUsuarioForm
                  cpf={usuario.cpf}
                  email={usuario.email}
                  id={usuario.id}
                  nome={usuario.nome}
                  perfilId={usuario.colegios[0]?.perfis[0]?.perfilId}
                  perfis={perfis}
                  posto={usuario.posto}
                  username={usuario.username}
                />
              </div>
            ),
          },
        ]}
        emptyMessage="Nenhum usuario vinculado ao colegio ativo."
        getRowId={(usuario) => usuario.id}
        rows={usuarios}
      />
      {resultado.totalPaginas > 1 ? (
        <div className="mt-3 flex gap-2 text-sm">
          {resultado.page > 1 ? (
            <Link
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5"
              href={linkPagina(resultado.page - 1)}
            >
              Anterior
            </Link>
          ) : null}
          {resultado.page < resultado.totalPaginas ? (
            <Link
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5"
              href={linkPagina(resultado.page + 1)}
            >
              Próxima
            </Link>
          ) : null}
        </div>
      ) : null}
    </AdminPage>
  );
}
