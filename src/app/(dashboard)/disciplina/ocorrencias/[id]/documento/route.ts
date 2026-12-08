import { NextResponse } from "next/server";

import { prisma } from "@/db/prisma";
import { renderizarComunicacoes } from "@/lib/pdf/comunicacao-documento";
import { renderizarDocumentoPM } from "@/lib/pdf/pm-documento";
import { carregarComunicacoes } from "@/modules/disciplina/queries/comunicacoes-impressao";
import {
  specDecisao,
  specDespacho,
  specParecer,
  specPortaria,
  specTermoCiencia,
} from "@/modules/disciplina/queries/get-dados-documento";
import { escopoOcorrencia } from "@/modules/disciplina/services/escopo-acesso";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requireAnyPermission } from "@/modules/rbac/services/rbac-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await requireAnyPermission([
    PERMISSIONS.OCORRENCIAS_READ_OWN,
    PERMISSIONS.OCORRENCIAS_READ_SCHOOL,
  ]);
  await params; // id da ocorrencia so organiza a URL - cada tipo usa seu proprio id de query.
  const sp = new URL(request.url).searchParams;
  const tipo = sp.get("tipo") ?? "";
  const colegioId = context.colegioId;

  // Cada documento so sai para quem enxerga a ocorrencia dele.
  const escopo = escopoOcorrencia(context);
  const processoId = sp.get("processoId") ?? "";

  if (tipo === "COMUNICACAO") {
    const dados = await carregarComunicacoes([processoId], escopo);
    if (dados.length === 0) {
      return new NextResponse("Documento indisponivel.", { status: 404 });
    }
    return respostaPdf(await renderizarComunicacoes(dados), "comunicacao");
  }

  if (!(await podeVerOrigem(tipo, sp, escopo))) {
    return new NextResponse("Documento indisponivel.", { status: 404 });
  }

  let spec = null;
  switch (tipo) {
    case "TERMO_CIENCIA":
      spec = await specTermoCiencia(
        processoId,
        colegioId,
        sp.get("alvo") === "DECISAO" ? "DECISAO" : "OCORRENCIA",
      );
      break;
    case "DECISAO":
      spec = await specDecisao(processoId, colegioId);
      break;
    case "DESPACHO_RECONSIDERACAO":
      spec = await specDespacho(sp.get("reconsideracaoId") ?? "", colegioId);
      break;
    case "PORTARIA_AFASTAMENTO":
      spec = await specPortaria(sp.get("afastamentoId") ?? "", colegioId);
      break;
    case "PARECER_CONSELHO":
      spec = await specParecer(sp.get("conselhoId") ?? "", colegioId);
      break;
    default:
      return new NextResponse("Tipo de documento invalido.", { status: 400 });
  }

  if (!spec) {
    return new NextResponse("Documento indisponivel.", { status: 404 });
  }

  return respostaPdf(await renderizarDocumentoPM(spec), tipo.toLowerCase());
}

function respostaPdf(bytes: Uint8Array, nome: string) {
  return new NextResponse(bytes.slice().buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nome}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

async function podeVerOrigem(
  tipo: string,
  sp: URLSearchParams,
  escopo: ReturnType<typeof escopoOcorrencia>,
): Promise<boolean> {
  const noEscopo = { ocorrenciaAluno: { ocorrencia: escopo } };
  switch (tipo) {
    case "TERMO_CIENCIA":
    case "DECISAO":
      return (
        (await prisma.ocorrenciaAluno.count({
          where: { id: sp.get("processoId") ?? "", ocorrencia: escopo },
        })) > 0
      );
    case "DESPACHO_RECONSIDERACAO":
      return (
        (await prisma.reconsideracao.count({
          where: { id: sp.get("reconsideracaoId") ?? "", ...noEscopo },
        })) > 0
      );
    case "PORTARIA_AFASTAMENTO":
      return (
        (await prisma.afastamentoCautelar.count({
          where: { id: sp.get("afastamentoId") ?? "", ...noEscopo },
        })) > 0
      );
    case "PARECER_CONSELHO":
      return (
        (await prisma.conselhoDisciplinar.count({
          where: { id: sp.get("conselhoId") ?? "", ...noEscopo },
        })) > 0
      );
    default:
      // Tipo desconhecido: o switch principal responde 400.
      return true;
  }
}
