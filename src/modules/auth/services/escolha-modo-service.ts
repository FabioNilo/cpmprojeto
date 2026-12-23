import "server-only";

import { prisma } from "@/db/prisma";
import type { RequestMetadata } from "@/lib/http/request-metadata";
import { verifyPassword } from "@/lib/security/password";
import { registerAudit } from "@/modules/auditoria/services/audit-service";

import {
  avaliarBloqueioLogin,
  registrarTentativaLogin,
} from "./login-throttle-service";
import { ehModoValido, MODOS, resolverModo, type ModoAcesso } from "./modo-acesso";

export type ResultadoEscolhaModo =
  | { ok: true; modo: ModoAcesso }
  | {
      ok: false;
      motivo:
        | "MODO_INVALIDO"
        | "CONTA_DE_UM_MODO"
        | "SENHA_OBRIGATORIA"
        | "SENHA_INVALIDA"
        | "BLOQUEADO";
    };

// Define o modo da sessao. A primeira escolha (logo apos o login, a senha acabou
// de ser digitada) nao pede senha; TROCAR de modo depois exige a senha de novo.
export async function aplicarEscolhaDeModo(input: {
  sessaoId: string;
  usuarioId: string;
  colegioId: string;
  modoSolicitado: unknown;
  senha?: string;
  metadata?: RequestMetadata;
}): Promise<ResultadoEscolhaModo> {
  if (!ehModoValido(input.modoSolicitado)) {
    return { ok: false, motivo: "MODO_INVALIDO" };
  }
  const modo = input.modoSolicitado;

  const sessao = await prisma.sessao.findUnique({
    where: { id: input.sessaoId },
    select: { modo: true },
  });
  const vinculo = await prisma.usuarioColegio.findUnique({
    where: {
      usuarioId_colegioId: {
        usuarioId: input.usuarioId,
        colegioId: input.colegioId,
      },
    },
    select: {
      usuario: {
        select: { passwordHash: true, responsavel: { select: { id: true } } },
      },
      perfis: { select: { perfil: { select: { codigo: true } } } },
    },
  });
  if (!sessao || !vinculo) {
    return { ok: false, motivo: "CONTA_DE_UM_MODO" };
  }

  const resolucao = resolverModo({
    perfis: vinculo.perfis.map((p) => p.perfil.codigo),
    temRegistroResponsavel: vinculo.usuario.responsavel !== null,
    modoSessao: sessao.modo,
  });
  if (resolucao.modosDisponiveis.length < 2) {
    return { ok: false, motivo: "CONTA_DE_UM_MODO" };
  }

  const trocando = sessao.modo !== null;
  if (trocando && sessao.modo === modo) {
    return { ok: true, modo };
  }

  if (trocando) {
    if (!input.senha) return { ok: false, motivo: "SENHA_OBRIGATORIA" };

    const identificador = `modo:${input.usuarioId}`;
    const bloqueio = await avaliarBloqueioLogin({
      identificador,
      ip: input.metadata?.ip,
    });
    if (bloqueio.bloqueado) return { ok: false, motivo: "BLOQUEADO" };

    const valida = await verifyPassword(
      input.senha,
      vinculo.usuario.passwordHash,
    );
    await registrarTentativaLogin({
      identificador,
      sucesso: valida,
      metadata: input.metadata,
    });
    if (!valida) {
      await registerAudit({
        usuarioId: input.usuarioId,
        colegioId: input.colegioId,
        acao: "TROCA_MODO_NEGADA",
        entidade: "sessoes",
        entidadeId: input.sessaoId,
        dadosNovos: { modoSolicitado: modo, motivo: "SENHA_INVALIDA" },
        metadata: input.metadata,
        modo: sessao.modo ?? undefined,
      });
      return { ok: false, motivo: "SENHA_INVALIDA" };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.sessao.update({
      where: { id: input.sessaoId },
      data: { modo },
    });
    await registerAudit(
      {
        usuarioId: input.usuarioId,
        colegioId: input.colegioId,
        acao: trocando ? "TROCA_MODO" : "ESCOLHA_MODO",
        entidade: "sessoes",
        entidadeId: input.sessaoId,
        dadosAnteriores: { modo: sessao.modo },
        dadosNovos: { modo },
        metadata: input.metadata,
        modo,
      },
      tx,
    );
  });

  return { ok: true, modo };
}

export { MODOS };
