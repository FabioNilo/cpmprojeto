import "server-only";

import { prisma } from "@/db/prisma";

// So quem aparece nos registros que a auditoria deste colegio ja mostra (os do
// colegio e os eventos globais): o select nao revela nenhum nome alem desses.
export async function listUsuariosAuditados(colegioId: string) {
  return prisma.usuario.findMany({
    where: {
      auditorias: { some: { OR: [{ colegioId }, { colegioId: null }] } },
    },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
    select: { id: true, nome: true },
  });
}
