import { NextResponse } from "next/server";

import { prisma } from "@/db/prisma";
import { urlAssinada } from "@/lib/storage/storage";
import { getTenantContext } from "@/modules/tenancy/services/tenant-context";

export const dynamic = "force-dynamic";

// Download, pelo responsavel, dos arquivos dos avisos de falta/atraso dos
// filhos dele. Outros anexos do sistema nao passam por aqui.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getTenantContext();
  const { id } = await params;

  const anexo = await prisma.anexo.findFirst({
    where: {
      id,
      colegioId: context.colegioId,
      removidoEm: null,
      avisoAusencia: {
        aluno: {
          responsaveis: { some: { responsavel: { usuarioId: context.usuarioId } } },
        },
      },
    },
    select: { storagePath: true, contentType: true, nomeArquivo: true },
  });
  if (!anexo) {
    return new NextResponse("Arquivo nao encontrado.", { status: 404 });
  }
  try {
    const url = await urlAssinada(anexo.storagePath, 120, {
      contentType: anexo.contentType,
      nomeArquivo: anexo.nomeArquivo,
    });
    return NextResponse.redirect(new URL(url, request.url));
  } catch {
    return new NextResponse("Armazenamento indisponivel.", { status: 502 });
  }
}
