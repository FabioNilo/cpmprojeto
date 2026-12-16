import "server-only";

import { prisma } from "@/db/prisma";

// LGPD: so gente do colegio ativo (com vinculo ou com registro neste colegio)
// entra no select. Quem so tem evento global, de outro colegio ou responsavel,
// continua na tabela, mas nao e reunido numa lista de nomes.
export async function listUsuariosAuditados(colegioId: string) {
  return prisma.usuario.findMany({
    where: {
      OR: [
        { auditorias: { some: { colegioId } } },
        {
          colegios: { some: { colegioId } },
          auditorias: { some: { colegioId: null } },
        },
      ],
    },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
    select: { id: true, nome: true },
  });
}
