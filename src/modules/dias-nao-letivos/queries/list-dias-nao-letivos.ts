import "server-only";

import { prisma } from "@/db/prisma";

export async function listDiasNaoLetivos(colegioId: string) {
  const linhas = await prisma.diaNaoLetivo.findMany({
    where: { colegioId },
    orderBy: { data: "asc" },
    select: { id: true, data: true, motivo: true },
  });
  return linhas.map((l) => ({
    id: l.id,
    chave: l.data.toISOString().slice(0, 10),
    motivo: l.motivo,
  }));
}
