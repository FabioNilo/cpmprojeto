import { NextResponse } from "next/server";

import { getCurrentSession } from "@/modules/auth/services/session-service";
import { limiteDaSessao } from "@/modules/auth/services/sessao-regras";

export const dynamic = "force-dynamic";

const semCache = { "Cache-Control": "no-store" };

async function responder(renovar: boolean) {
  const session = await getCurrentSession({ renovar });

  if (!session) {
    return NextResponse.json({ ativa: false }, { status: 401, headers: semCache });
  }

  return NextResponse.json(
    {
      ativa: true,
      expiraEm: limiteDaSessao(session).getTime(),
      agora: Date.now(),
    },
    { headers: semCache },
  );
}

// Usado pelo relogio da sessao no navegador. GET so consulta (nao renova:
// o relogio nao pode manter a sessao viva sozinho; serve para ressincronizar
// e detectar novo login feito em outra aba). Nao devolve dado pessoal.
export async function GET() {
  return responder(false);
}

// POST = a pessoa esta usando a tela (digitando, clicando): conta como
// atividade e renova o prazo.
export async function POST() {
  return responder(true);
}
