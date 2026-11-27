import { NextResponse } from "next/server";

import {
  driverStorage,
  lerDoDisco,
  verificarLinkLocal,
} from "@/lib/storage/storage-core";

export const dynamic = "force-dynamic";

// Serve anexos do driver "disk" (dev/testes). O link e assinado e expira em
// poucos minutos, como a URL assinada do R2; em producao (R2) a rota nao existe.
export async function GET(request: Request) {
  if (driverStorage() !== "disk") {
    return new NextResponse("Nao encontrado.", { status: 404 });
  }
  const alvo = verificarLinkLocal(new URL(request.url).searchParams);
  if (!alvo) {
    return new NextResponse("Link invalido ou expirado.", { status: 403 });
  }
  try {
    const dados = await lerDoDisco(alvo.chave);
    return new NextResponse(new Uint8Array(dados), {
      headers: {
        "Content-Type": alvo.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Arquivo nao encontrado.", { status: 404 });
  }
}
