import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/db/prisma";
import { ROLE_CODES } from "@/modules/rbac/permissions";

export const USUARIOS_POR_PAGINA = 25;

export async function listUsuariosByColegio(
  colegioId: string,
  includeAdministradores = true,
  opcoes: { page?: number; termo?: string } = {},
) {
  const termo = opcoes.termo?.trim();
  const where: Prisma.UsuarioWhereInput = {
    colegios: {
      some: {
        colegioId,
      },
    },
    ...(termo
      ? {
          OR: [
            { nome: { contains: termo, mode: "insensitive" } },
            { username: { contains: termo, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(includeAdministradores
      ? {}
      : {
          NOT: {
            colegios: {
              some: {
                colegioId,
                perfis: {
                  some: {
                    perfil: {
                      codigo: ROLE_CODES.ADMINISTRADOR,
                    },
                  },
                },
              },
            },
          },
        }),
  };

  const total = await prisma.usuario.count({ where });
  const totalPaginas = Math.max(1, Math.ceil(total / USUARIOS_POR_PAGINA));
  const page = Math.min(
    Math.max(1, Math.floor(opcoes.page ?? 1) || 1),
    totalPaginas,
  );

  const linhas = await prisma.usuario.findMany({
    where,
    orderBy: [{ nome: "asc" }, { id: "asc" }],
    skip: (page - 1) * USUARIOS_POR_PAGINA,
    take: USUARIOS_POR_PAGINA,
    select: {
      id: true,
      nome: true,
      posto: true,
      username: true,
      email: true,
      cpf: true,
      ativo: true,
      colegios: {
        where: { colegioId },
        select: {
          id: true,
          perfis: {
            select: {
              perfilId: true,
              perfil: {
                select: {
                  codigo: true,
                  nome: true,
                },
              },
            },
          },
        },
      },
    },
  });

  return { linhas, total, page, totalPaginas };
}
