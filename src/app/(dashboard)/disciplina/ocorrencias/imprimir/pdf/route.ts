import { NextResponse } from "next/server";
import { z } from "zod";

import { getRequestMetadata } from "@/lib/http/request-metadata";
import { renderizarComunicacoes } from "@/lib/pdf/comunicacao-documento";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import {
  carregarComunicacoes,
  LIMITE_LOTE,
} from "@/modules/disciplina/queries/comunicacoes-impressao";
import { escopoOcorrencia } from "@/modules/disciplina/services/escopo-acesso";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requireAnyPermission } from "@/modules/rbac/services/rbac-service";

export const dynamic = "force-dynamic";

const idsSchema = z.array(z.string().uuid()).min(1).max(LIMITE_LOTE);

export async function POST(request: Request) {
  const context = await requireAnyPermission([
    PERMISSIONS.OCORRENCIAS_READ_OWN,
    PERMISSIONS.OCORRENCIAS_READ_SCHOOL,
  ]);
  const ids = idsSchema.safeParse((await request.formData()).getAll("processoId"));
  if (!ids.success) {
    return new NextResponse(
      `Selecione de 1 a ${LIMITE_LOTE} comunicacoes.`,
      { status: 400 },
    );
  }

  const dados = await carregarComunicacoes(ids.data, escopoOcorrencia(context));
  if (dados.length === 0) {
    return new NextResponse("Documento indisponivel.", { status: 404 });
  }
  const bytes = await renderizarComunicacoes(dados);

  await registerAudit({
    usuarioId: context.usuarioId,
    colegioId: context.colegioId,
    acao: "IMPRESSAO_LOTE_COMUNICACOES",
    entidade: "ocorrencia_alunos",
    dadosNovos: {
      quantidade: dados.length,
      numeros: dados.map((d) => d.numeroProcesso ?? ""),
    },
    metadata: await getRequestMetadata(),
  });

  return new NextResponse(bytes.slice().buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="comunicacoes.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
