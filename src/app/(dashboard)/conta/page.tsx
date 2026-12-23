import Link from "next/link";

import { FormSection } from "@/components/forms/form-section";
import { AdminPage } from "@/components/layout/admin-page";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

import { ChangePasswordForm } from "./change-password-form";

export const dynamic = "force-dynamic";

export default async function ContaPage() {
  const context = await requirePermission(PERMISSIONS.DASHBOARD_ACCESS);

  return (
    <AdminPage
      description="Configurações da sua conta."
      eyebrow="Conta"
      title="Minha conta"
    >
      {context.modosDisponiveis.length > 1 ? (
        <FormSection
          description="Você também é responsável por aluno. Para trocar de modo será pedida a senha novamente."
          title="Modo de acesso"
        >
          <Link
            className="inline-flex h-10 items-center rounded-md border border-slate-300 px-4 text-sm font-semibold text-slate-700"
            href="/escolher-modo"
          >
            Trocar para o modo responsável
          </Link>
        </FormSection>
      ) : null}
      <FormSection
        description="Ao alterar a senha, as suas outras sessões ativas são encerradas."
        title="Alterar senha"
      >
        <ChangePasswordForm />
      </FormSection>
    </AdminPage>
  );
}
