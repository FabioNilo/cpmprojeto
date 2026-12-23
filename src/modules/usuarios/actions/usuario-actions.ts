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
  alterarPerfilUsuarioSchema,
  createUsuarioSchema,
  toggleUsuarioSchema,
  updateUsuarioSchema,
} from "../schemas/usuario-schema";

function canManageAdministrador(contextPerfis: string[]): boolean {
  return contextPerfis.includes(ROLE_CODES.ADMINISTRADOR);
}

async function assertAssignablePerfil(
  perfilId: number,
  allowAdministrador: boolean,
  options: { permitirChefeSetor?: boolean } = {},
): Promise<string> {
  const perfil = await prisma.perfil.findFirst({
    where: {
      id: perfilId,
      ativo: true,
    },
    select: {
      codigo: true,
    },
  });

  if (!perfil) {
    throw new Error("PERFIL_INVALIDO");
  }

  if (!allowAdministrador && perfil.codigo === ROLE_CODES.ADMINISTRADOR) {
    throw new Error("ADMINISTRADOR_PROTEGIDO");
  }

  // Chefe de setor so nasce pela tela propria (setor + permissoes + anti-escalada).
  if (
    perfil.codigo === ROLE_CODES.CHEFE_DE_SETOR &&
    !options.permitirChefeSetor
  ) {
    throw new Error("CHEFE_SETOR_TELA_PROPRIA");
  }

  return perfil.codigo;
}

export async function createUsuarioAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const parsed = createUsuarioSchema.safeParse({
    nome: formData.get("nome"),
    posto: formData.get("posto"),
    username: formData.get("username"),
    email: formData.get("email"),
    cpf: formData.get("cpf"),
    password: formData.get("password"),
    perfilId: formData.get("perfilId"),
  });

  if (!parsed.success) {
    return actionError("Confira os dados do usuário.");
  }

  try {
    await assertAssignablePerfil(
      parsed.data.perfilId,
      canManageAdministrador(context.perfis),
    );

    const metadata = await getRequestMetadata();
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
        },
      });

      await tx.usuarioColegioPerfil.create({
        data: {
          usuarioColegioId: vinculo.id,
          perfilId: parsed.data.perfilId,
        },
      });

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "CRIACAO_USUARIO",
          entidade: "usuarios",
          entidadeId: created.id,
          dadosNovos: {
            nome: created.nome,
            username: created.username,
          },
          metadata,
        },
        tx,
      );

      return created;
    });

    revalidatePath("/usuarios");
    return actionSuccess(`Usuário ${usuario.nome} criado.`);
  } catch (error) {
    if (error instanceof Error && error.message === "PERFIL_INVALIDO") {
      return actionError("Perfil inválido para o colégio ativo.");
    }

    if (error instanceof Error && error.message === "CHEFE_SETOR_TELA_PROPRIA") {
      return actionError(
        "Chefe de setor é cadastrado em Usuários > Chefes de setor.",
      );
    }

    if (error instanceof Error && error.message === "ADMINISTRADOR_PROTEGIDO") {
      return actionError("Diretores não podem criar usuário administrador.");
    }

    if (isUniqueConstraintError(error)) {
      return actionError("Já existe usuário com esse login, CPF ou email.");
    }

    return actionError("Não foi possível criar o usuário.");
  }
}

export async function toggleUsuarioAction(formData: FormData): Promise<void> {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const parsed = toggleUsuarioSchema.safeParse({
    id: formData.get("id"),
    ativo: formData.get("ativo"),
  });

  if (!parsed.success) {
    return;
  }

  const allowAdministrador = canManageAdministrador(context.perfis);
  const usuario = await prisma.usuario.findFirst({
    where: {
      id: parsed.data.id,
      colegios: {
        some: {
          colegioId: context.colegioId,
        },
      },
    },
    select: {
      id: true,
      colegios: {
        where: { colegioId: context.colegioId },
        select: {
          perfis: {
            select: {
              perfil: {
                select: {
                  codigo: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!usuario) {
    return;
  }

  const isTargetAdministrador = usuario.colegios[0]?.perfis.some(
    (usuarioPerfil) => usuarioPerfil.perfil.codigo === ROLE_CODES.ADMINISTRADOR,
  );

  if (isTargetAdministrador && !allowAdministrador) {
    await registerAudit({
      usuarioId: context.usuarioId,
      colegioId: context.colegioId,
      acao: "ALTERACAO_USUARIO_NEGADA",
      entidade: "usuarios",
      entidadeId: usuario.id,
      dadosNovos: {
        motivo: "ADMINISTRADOR_PROTEGIDO",
      },
      metadata: await getRequestMetadata(),
    });
    return;
  }

  await prisma.usuario.update({
    where: { id: usuario.id },
    data: { ativo: parsed.data.ativo },
  });

  await registerAudit({
    usuarioId: context.usuarioId,
    colegioId: context.colegioId,
    acao: "ALTERACAO_USUARIO",
    entidade: "usuarios",
    entidadeId: usuario.id,
    dadosNovos: {
      ativo: parsed.data.ativo,
    },
    metadata: await getRequestMetadata(),
  });

  revalidatePath("/usuarios");
}

export async function updateUsuarioAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const parsed = updateUsuarioSchema.safeParse({
    id: formData.get("id"),
    nome: formData.get("nome"),
    posto: formData.get("posto"),
    username: formData.get("username"),
    email: formData.get("email"),
    cpf: formData.get("cpf"),
    password: formData.get("password"),
    perfilId: formData.get("perfilId"),
  });

  if (!parsed.success) {
    return actionError("Confira os dados do usuário.");
  }

  try {
    const allowAdministrador = canManageAdministrador(context.perfis);

    // Na edicao o chefe de setor so e aceito se o alvo JA for chefe (checado
    // dentro da transacao); nunca promove alguem a chefe por aqui.
    const codigoPerfil = await assertAssignablePerfil(
      parsed.data.perfilId,
      allowAdministrador,
      { permitirChefeSetor: true },
    );

    const metadata = await getRequestMetadata();
    const usuario = await prisma.$transaction(async (tx) => {
      const previous = await tx.usuario.findFirst({
        where: {
          id: parsed.data.id,
          colegios: {
            some: {
              colegioId: context.colegioId,
            },
          },
        },
        select: {
          id: true,
          nome: true,
          posto: true,
          username: true,
          email: true,
          cpf: true,
          responsavel: { select: { id: true } },
          colegios: {
            where: { colegioId: context.colegioId },
            select: {
              id: true,
              perfis: {
                select: {
                  perfilId: true,
                  perfil: {
                    select: {
                      codigo: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!previous || !previous.colegios[0]) {
        throw new Error("USUARIO_FORA_DO_COLEGIO");
      }

      const isTargetAdministrador = previous.colegios[0].perfis.some(
        (usuarioPerfil) =>
          usuarioPerfil.perfil.codigo === ROLE_CODES.ADMINISTRADOR,
      );

      if (isTargetAdministrador && !allowAdministrador) {
        throw new Error("ADMINISTRADOR_PROTEGIDO");
      }

      const jaEraChefe = previous.colegios[0].perfis.some(
        (usuarioPerfil) =>
          usuarioPerfil.perfil.codigo === ROLE_CODES.CHEFE_DE_SETOR,
      );
      const seraChefe = codigoPerfil === ROLE_CODES.CHEFE_DE_SETOR;
      if (seraChefe && !jaEraChefe) {
        throw new Error("CHEFE_SETOR_TELA_PROPRIA");
      }

      const passwordHash = parsed.data.password
        ? await hashPassword(parsed.data.password)
        : undefined;

      const updated = await tx.usuario.update({
        where: { id: previous.id },
        data: {
          nome: parsed.data.nome,
          posto: parsed.data.posto,
          username: parsed.data.username,
          email: parsed.data.email,
          cpf: parsed.data.cpf,
          ...(passwordHash ? { passwordHash } : {}),
        },
      });

      const usuarioColegioId = previous.colegios[0].id;

      // O perfil RESPONSAVEL de um PM-pai (conta dupla: servico + portal) nao
      // pode ser apagado ao trocar o perfil de servico.
      await tx.usuarioColegioPerfil.deleteMany({
        where: {
          usuarioColegioId,
          perfilId: {
            not: parsed.data.perfilId,
          },
          ...(previous.responsavel
            ? { perfil: { codigo: { not: ROLE_CODES.RESPONSAVEL } } }
            : {}),
        },
      });
      // Quem deixa de ser chefe de setor perde as permissoes individuais.
      if (!seraChefe) {
        await tx.usuarioColegioPermissao.deleteMany({
          where: { usuarioColegioId },
        });
      }

      await tx.usuarioColegioPerfil.upsert({
        where: {
          usuarioColegioId_perfilId: {
            usuarioColegioId,
            perfilId: parsed.data.perfilId,
          },
        },
        update: {},
        create: {
          usuarioColegioId,
          perfilId: parsed.data.perfilId,
        },
      });

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "ALTERACAO_USUARIO",
          entidade: "usuarios",
          entidadeId: updated.id,
          dadosAnteriores: {
            nome: previous.nome,
            posto: previous.posto,
            username: previous.username,
            email: previous.email,
            cpf: previous.cpf,
            perfis: previous.colegios[0].perfis.map(
              (perfil) => perfil.perfil.codigo,
            ),
          },
          dadosNovos: {
            nome: updated.nome,
            posto: updated.posto,
            username: updated.username,
            email: updated.email,
            cpf: updated.cpf,
            perfilId: parsed.data.perfilId,
            senhaAlterada: Boolean(parsed.data.password),
          },
          metadata,
        },
        tx,
      );

      return updated;
    });

    revalidatePath("/usuarios");
    return actionSuccess(`Usuário ${usuario.nome} atualizado.`);
  } catch (error) {
    if (error instanceof Error && error.message === "USUARIO_FORA_DO_COLEGIO") {
      return actionError("Usuário não pertence ao colégio ativo.");
    }

    if (error instanceof Error && error.message === "PERFIL_INVALIDO") {
      return actionError("Perfil inválido para o colégio ativo.");
    }

    if (error instanceof Error && error.message === "CHEFE_SETOR_TELA_PROPRIA") {
      return actionError(
        "Chefe de setor é cadastrado em Usuários > Chefes de setor.",
      );
    }

    if (error instanceof Error && error.message === "ADMINISTRADOR_PROTEGIDO") {
      return actionError("Diretores não podem alterar administradores.");
    }

    if (isUniqueConstraintError(error)) {
      return actionError("Já existe usuário com esse login, CPF ou email.");
    }

    return actionError("Não foi possível atualizar o usuário.");
  }
}

// Troca rapida do perfil de um usuario no colegio ativo (sem abrir o cadastro
// completo). Mesmas travas da edicao: administrador protegido, chefe de setor so
// pela tela propria, perfil RESPONSAVEL de PM-pai preservado. Nao permite que a
// pessoa altere o proprio perfil.
export async function alterarPerfilUsuarioAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.USUARIOS_MANAGE);
  const parsed = alterarPerfilUsuarioSchema.safeParse({
    id: formData.get("id"),
    perfilId: formData.get("perfilId"),
  });

  if (!parsed.success) {
    return actionError("Escolha o usuário e o perfil.");
  }

  if (parsed.data.id === context.usuarioId) {
    return actionError("Você não pode alterar o seu próprio perfil.");
  }

  try {
    const allowAdministrador = canManageAdministrador(context.perfis);
    const codigoNovo = await assertAssignablePerfil(
      parsed.data.perfilId,
      allowAdministrador,
      { permitirChefeSetor: true },
    );
    const metadata = await getRequestMetadata();

    const resultado = await prisma.$transaction(async (tx) => {
      const alvo = await tx.usuario.findFirst({
        where: {
          id: parsed.data.id,
          colegios: { some: { colegioId: context.colegioId } },
        },
        select: {
          id: true,
          nome: true,
          responsavel: { select: { id: true } },
          colegios: {
            where: { colegioId: context.colegioId },
            select: {
              id: true,
              perfis: {
                select: {
                  perfilId: true,
                  perfil: { select: { codigo: true, nome: true } },
                },
              },
            },
          },
        },
      });

      const vinculo = alvo?.colegios[0];
      if (!alvo || !vinculo) {
        throw new Error("USUARIO_FORA_DO_COLEGIO");
      }

      const codigosAntes = vinculo.perfis.map((p) => p.perfil.codigo);
      if (
        codigosAntes.includes(ROLE_CODES.ADMINISTRADOR) &&
        !allowAdministrador
      ) {
        throw new Error("ADMINISTRADOR_PROTEGIDO");
      }

      const jaEraChefe = codigosAntes.includes(ROLE_CODES.CHEFE_DE_SETOR);
      const seraChefe = codigoNovo === ROLE_CODES.CHEFE_DE_SETOR;
      if (seraChefe && !jaEraChefe) {
        throw new Error("CHEFE_SETOR_TELA_PROPRIA");
      }

      const perfisDeServico = vinculo.perfis.filter(
        (p) => !(alvo.responsavel && p.perfil.codigo === ROLE_CODES.RESPONSAVEL),
      );
      if (
        perfisDeServico.length === 1 &&
        perfisDeServico[0].perfilId === parsed.data.perfilId
      ) {
        return { alterado: false as const, nome: alvo.nome };
      }

      await tx.usuarioColegioPerfil.deleteMany({
        where: {
          usuarioColegioId: vinculo.id,
          perfilId: { not: parsed.data.perfilId },
          ...(alvo.responsavel
            ? { perfil: { codigo: { not: ROLE_CODES.RESPONSAVEL } } }
            : {}),
        },
      });
      if (jaEraChefe && !seraChefe) {
        await tx.usuarioColegioPermissao.deleteMany({
          where: { usuarioColegioId: vinculo.id },
        });
      }
      await tx.usuarioColegioPerfil.upsert({
        where: {
          usuarioColegioId_perfilId: {
            usuarioColegioId: vinculo.id,
            perfilId: parsed.data.perfilId,
          },
        },
        update: {},
        create: {
          usuarioColegioId: vinculo.id,
          perfilId: parsed.data.perfilId,
        },
      });

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "ALTERACAO_PERFIL_USUARIO",
          entidade: "usuarios",
          entidadeId: alvo.id,
          dadosAnteriores: { perfis: codigosAntes },
          dadosNovos: {
            perfilId: parsed.data.perfilId,
            perfil: codigoNovo,
            permissoesIndividuaisRemovidas: jaEraChefe && !seraChefe,
          },
          metadata,
        },
        tx,
      );

      return { alterado: true as const, nome: alvo.nome };
    });

    revalidatePath("/usuarios");
    return actionSuccess(
      resultado.alterado
        ? `Perfil de ${resultado.nome} alterado.`
        : `${resultado.nome} já tem esse perfil.`,
    );
  } catch (error) {
    if (error instanceof Error && error.message === "USUARIO_FORA_DO_COLEGIO") {
      return actionError("Usuário não pertence ao colégio ativo.");
    }
    if (error instanceof Error && error.message === "PERFIL_INVALIDO") {
      return actionError("Perfil inválido para o colégio ativo.");
    }
    if (error instanceof Error && error.message === "CHEFE_SETOR_TELA_PROPRIA") {
      return actionError(
        "Chefe de setor é cadastrado em Usuários > Chefes de setor.",
      );
    }
    if (error instanceof Error && error.message === "ADMINISTRADOR_PROTEGIDO") {
      return actionError("Diretores não podem alterar administradores.");
    }
    return actionError("Não foi possível alterar o perfil.");
  }
}
