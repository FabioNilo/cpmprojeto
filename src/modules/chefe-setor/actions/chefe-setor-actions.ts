"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/db/prisma";
import {
  actionError,
  actionSuccess,
  type ActionState,
} from "@/lib/actions/action-state";
import { isUniqueConstraintError } from "@/lib/db/prisma-errors";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { hashPassword } from "@/lib/security/password";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

import {
  atualizarPermissoesChefeSetorSchema,
  createChefeSetorSchema,
} from "../schemas/chefe-setor-schema";
import {
  MENSAGENS_CONCESSAO,
  validarConcessao,
} from "../services/chefe-setor-rules";

async function auditarNegada(
  context: { usuarioId: string; colegioId: string },
  alvoId: string,
  motivo: string,
  permissoes: string[],
) {
  await registerAudit({
    usuarioId: context.usuarioId,
    colegioId: context.colegioId,
    acao: "CONCESSAO_PERMISSAO_NEGADA",
    entidade: "usuarios",
    entidadeId: alvoId,
    dadosNovos: { motivo, permissoes },
    metadata: await getRequestMetadata(),
  });
}

export async function createChefeSetorAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const parsed = createChefeSetorSchema.safeParse({
    nome: formData.get("nome"),
    posto: formData.get("posto"),
    setor: formData.get("setor"),
    username: formData.get("username"),
    email: formData.get("email"),
    cpf: formData.get("cpf"),
    password: formData.get("password"),
    permissoes: formData.getAll("permissoes").map(String),
  });

  if (!parsed.success) {
    return actionError("Confira os dados do chefe de setor.");
  }

  const catalogo = (
    await prisma.permissao.findMany({ select: { codigo: true } })
  ).map((p) => p.codigo);

  // Usuario novo: nao existe id ainda; "" nunca coincide com o autor.
  const concessao = validarConcessao({
    autorId: context.usuarioId,
    alvoId: "",
    permissoesDoAutor: context.permissoes,
    solicitadas: parsed.data.permissoes,
    catalogo,
  });

  if (!concessao.ok) {
    await auditarNegada(context, "novo", concessao.motivo, concessao.permissoes);
    return actionError(MENSAGENS_CONCESSAO[concessao.motivo]);
  }

  try {
    const metadata = await getRequestMetadata();
    const perfil = await prisma.perfil.findFirst({
      where: { codigo: ROLE_CODES.CHEFE_DE_SETOR, ativo: true },
      select: { id: true },
    });
    if (!perfil) {
      return actionError("Perfil de chefe de setor indisponível.");
    }
    const permissoesDb = await prisma.permissao.findMany({
      where: { codigo: { in: concessao.permissoes } },
      select: { id: true },
    });

    const usuario = await prisma.$transaction(async (tx) => {
      const created = await tx.usuario.create({
        data: {
          nome: parsed.data.nome,
          posto: parsed.data.posto,
          username: parsed.data.username,
          email: parsed.data.email,
          cpf: parsed.data.cpf,
          passwordHash: await hashPassword(parsed.data.password),
        },
      });
      const vinculo = await tx.usuarioColegio.create({
        data: {
          usuarioId: created.id,
          colegioId: context.colegioId,
          setor: parsed.data.setor,
        },
      });
      await tx.usuarioColegioPerfil.create({
        data: { usuarioColegioId: vinculo.id, perfilId: perfil.id },
      });
      await tx.usuarioColegioPermissao.createMany({
        data: permissoesDb.map((p) => ({
          usuarioColegioId: vinculo.id,
          permissaoId: p.id,
          concedidaPorId: context.usuarioId,
        })),
      });
      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "CRIACAO_CHEFE_SETOR",
          entidade: "usuarios",
          entidadeId: created.id,
          dadosNovos: {
            nome: created.nome,
            username: created.username,
            setor: parsed.data.setor,
            permissoes: concessao.permissoes,
          },
          metadata,
        },
        tx,
      );
      return created;
    });

    revalidatePath("/usuarios/chefes-de-setor");
    return actionSuccess(`Chefe de setor ${usuario.nome} criado.`);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return actionError("Já existe usuário com esse login, CPF ou email.");
    }
    return actionError("Não foi possível criar o chefe de setor.");
  }
}

export async function atualizarPermissoesChefeSetorAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const parsed = atualizarPermissoesChefeSetorSchema.safeParse({
    usuarioId: formData.get("usuarioId"),
    setor: formData.get("setor"),
    permissoes: formData.getAll("permissoes").map(String),
  });

  if (!parsed.success) {
    return actionError("Confira o setor e as permissões.");
  }

  const catalogo = (
    await prisma.permissao.findMany({ select: { codigo: true } })
  ).map((p) => p.codigo);

  try {
    const metadata = await getRequestMetadata();
    const resultado = await prisma.$transaction(async (tx) => {
      // Escopo por colegio: o alvo precisa ser chefe de setor DESTE colegio.
      const alvo = await tx.usuarioColegio.findFirst({
        where: {
          usuarioId: parsed.data.usuarioId,
          colegioId: context.colegioId,
          perfis: { some: { perfil: { codigo: ROLE_CODES.CHEFE_DE_SETOR } } },
        },
        select: {
          id: true,
          setor: true,
          permissoes: {
            select: { permissaoId: true, permissao: { select: { codigo: true } } },
          },
        },
      });
      if (!alvo) {
        throw new Error("ALVO_INVALIDO");
      }

      const atuais = alvo.permissoes.map((p) => p.permissao.codigo);
      // So o que e NOVO precisa estar na alcada de quem concede; manter ou
      // revogar o que ja existe e sempre permitido.
      const solicitadas = [...new Set(parsed.data.permissoes)];
      const adicionadas = solicitadas.filter((c) => !atuais.includes(c));

      const concessao = validarConcessao({
        autorId: context.usuarioId,
        alvoId: parsed.data.usuarioId,
        permissoesDoAutor: context.permissoes,
        solicitadas: adicionadas,
        catalogo,
      });
      if (!concessao.ok) {
        const erro = new Error("CONCESSAO_NEGADA") as Error & {
          motivo?: string;
          permissoes?: string[];
        };
        erro.motivo = concessao.motivo;
        erro.permissoes = concessao.permissoes;
        throw erro;
      }

      const finais = solicitadas.filter(
        (c) => atuais.includes(c) || concessao.permissoes.includes(c),
      );
      const removidas = atuais.filter((c) => !finais.includes(c));

      const permissoesDb = await tx.permissao.findMany({
        where: { codigo: { in: finais } },
        select: { id: true, codigo: true },
      });

      await tx.usuarioColegioPermissao.deleteMany({
        where: { usuarioColegioId: alvo.id },
      });
      await tx.usuarioColegioPermissao.createMany({
        data: permissoesDb.map((p) => ({
          usuarioColegioId: alvo.id,
          permissaoId: p.id,
          concedidaPorId: context.usuarioId,
        })),
      });
      await tx.usuarioColegio.update({
        where: { id: alvo.id },
        data: { setor: parsed.data.setor },
      });

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "ALTERACAO_PERMISSOES_CHEFE_SETOR",
          entidade: "usuarios",
          entidadeId: parsed.data.usuarioId,
          dadosAnteriores: { setor: alvo.setor, permissoes: atuais.sort() },
          dadosNovos: {
            setor: parsed.data.setor,
            permissoes: finais.sort(),
            adicionadas: concessao.permissoes,
            removidas,
          },
          metadata,
        },
        tx,
      );
      return finais.length;
    });

    revalidatePath("/usuarios/chefes-de-setor");
    return actionSuccess(`Permissões atualizadas (${resultado}).`);
  } catch (error) {
    if (error instanceof Error && error.message === "ALVO_INVALIDO") {
      return actionError("Chefe de setor não encontrado neste colégio.");
    }
    if (error instanceof Error && error.message === "CONCESSAO_NEGADA") {
      const e = error as Error & { motivo?: string; permissoes?: string[] };
      await auditarNegada(
        context,
        parsed.data.usuarioId,
        e.motivo ?? "",
        e.permissoes ?? [],
      );
      return actionError(
        MENSAGENS_CONCESSAO[e.motivo ?? ""] ?? "Concessão negada.",
      );
    }
    return actionError("Não foi possível atualizar as permissões.");
  }
}
