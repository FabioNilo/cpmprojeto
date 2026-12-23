import { NextResponse } from "next/server";

import { getCurrentSession } from "@/modules/auth/services/session-service";
import { fimDaSessao } from "@/modules/auth/services/sessao-regras";

export const dynamic = "force-dynamic";

// Usado pelo relogio da sessao no navegador (ressincronizar e detectar novo
// login feito em outra aba). Nao devolve dado pessoal.
export async function GET() {
  const session = await getCurrentSession();
  const semCache = { "Cache-Control": "no-store" };

  if (!session) {
    return NextResponse.json({ ativa: false }, { status: 401, headers: semCache });
  }

  const fim = Math.min(
    fimDaSessao(session.createdAt).getTime(),
    session.expiresAt.getTime(),
  );
  return NextResponse.json(
    { ativa: true, expiraEm: fim, agora: Date.now() },
    { headers: semCache },
  );
}
