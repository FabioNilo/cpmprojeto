import "server-only";

import { prisma } from "@/db/prisma";
import { ROLE_CODES } from "@/modules/rbac/permissions";

export async function listChefesDeSetor(colegioId: string) {
  const vinculos = await prisma.usuarioColegio.findMany({
    where: {
      colegioId,
      perfis: { some: { perfil: { codigo: ROLE_CODES.CHEFE_DE_SETOR } } },
    },
    orderBy: { usuario: { nome: "asc" } },
    select: {
      setor: true,
      usuario: {
        select: { id: true, nome: true, posto: true, username: true, ativo: true },
      },
      permissoes: { select: { permissao: { select: { codigo: true } } } },
    },
  });

  return vinculos.map((v) => ({
    usuario: v.usuario,
    setor: v.setor,
    permissoes: v.permissoes.map((p) => p.permissao.codigo).sort(),
  }));
}
