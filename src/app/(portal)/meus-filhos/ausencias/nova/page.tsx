import Link from "next/link";
import { redirect } from "next/navigation";

import { InformarAusenciaForm } from "@/modules/ausencias/components/informar-ausencia-form";
import { listFilhosDoResponsavel } from "@/modules/ausencias/queries/ausencias";
import { hojeBahia } from "@/modules/ausencias/services/ausencia-rules";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { getTenantContext } from "@/modules/tenancy/services/tenant-context";

export const dynamic = "force-dynamic";

export default async function NovaAusenciaPage() {
  const context = await getTenantContext();
  if (context.onboardingPendente) {
    redirect("/primeiro-acesso");
  }
  if (!context.permissoes.includes(PERMISSIONS.AUSENCIAS_INFORMAR)) {
    redirect("/meus-filhos");
  }
  const filhos = await listFilhosDoResponsavel(context.usuarioId, context.colegioId);

  return (
    <div className="space-y-4">
      <Link
        className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
        href="/meus-filhos"
      >
        Voltar
      </Link>
      <div>
        <h1 className="text-lg font-semibold text-slate-950">
          Informar falta ou atraso
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Explique o motivo e, se tiver, anexe o atestado ou relatório.
        </p>
      </div>
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        {filhos.length === 0 ? (
          <p className="text-sm text-slate-600">
            Nenhum aluno vinculado ao seu acesso. Fale com a secretaria do colégio.
          </p>
        ) : (
          <InformarAusenciaForm
            filhos={filhos}
            hoje={hojeBahia().toISOString().slice(0, 10)}
          />
        )}
      </section>
    </div>
  );
}
