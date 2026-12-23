"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/db/prisma";
import {
  actionError,
  actionSuccess,
  type ActionState,
} from "@/lib/actions/action-state";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

import {
  MENSAGEM_WHATSAPP_MAX,
  MODELO_WHATSAPP_MAX,
  normalizarTelefoneWhatsapp,
  urlWhatsapp,
} from "../services/whatsapp-rules";
import { bloquearConflitoDeInteresse } from "@/modules/disciplina/services/conflito-interesse-guard";

const envioSchema = z.object({
  ocorrenciaAlunoId: z.string().uuid(),
  responsavelId: z.string().uuid(),
  mensagem: z.string().trim().min(1).max(MENSAGEM_WHATSAPP_MAX),
});

export type ResultadoEnvioWhatsapp =
  | { ok: true; url: string }
  | { ok: false; erro: string };

// Registra que o link do WhatsApp foi aberto (quem, quando, para quem, com
// qual texto) e devolve a URL wa.me. Chamada direto pelo componente cliente,
// que abre a aba no clique e so depois leva a aba para a URL devolvida.
export async function registrarEnvioWhatsappAction(input: {
  ocorrenciaAlunoId: string;
  responsavelId: string;
  mensagem: string;
}): Promise<ResultadoEnvioWhatsapp> {
  const context = await requirePermission(PERMISSIONS.WHATSAPP_ENVIAR);
  const parsed = envioSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, erro: "Escreva a mensagem (até 3.000 caracteres)." };
  }

  const conflito = await bloquearConflitoDeInteresse(context, {
    ocorrenciaAlunoId: parsed.data.ocorrenciaAlunoId,
  });
  if (conflito) return { ok: false, erro: conflito.message ?? "Conflito de interesse." };

  try {
    const processo = await prisma.ocorrenciaAluno.findFirst({
      where: {
        id: parsed.data.ocorrenciaAlunoId,
        ocorrencia: { colegioId: context.colegioId },
      },
      select: {
        id: true,
        ocorrenciaId: true,
        numeroProcesso: true,
        aluno: {
          select: {
            responsaveis: {
              where: { responsavelId: parsed.data.responsavelId },
              select: { responsavel: { select: { id: true, telefone: true } } },
            },
          },
        },
      },
    });
    if (!processo) {
      return { ok: false, erro: "Processo não encontrado no colégio ativo." };
    }
    if (!processo.numeroProcesso) {
      return { ok: false, erro: "Envie a comunicação antes de avisar o responsável." };
    }
    const vinculo = processo.aluno.responsaveis[0];
    if (!vinculo) {
      return { ok: false, erro: "Este responsável não está vinculado ao aluno." };
    }
    const telefone = normalizarTelefoneWhatsapp(vinculo.responsavel.telefone);
    if (!telefone) {
      return {
        ok: false,
        erro: "Telefone do responsável inválido para WhatsApp. Corrija o cadastro.",
      };
    }

    const metadata = await getRequestMetadata();
    await prisma.$transaction(async (tx) => {
      const envio = await tx.envioWhatsapp.create({
        data: {
          colegioId: context.colegioId,
          ocorrenciaAlunoId: processo.id,
          responsavelId: vinculo.responsavel.id,
          telefone,
          mensagem: parsed.data.mensagem,
          enviadoPorId: context.usuarioId,
        },
      });
      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "ENVIO_WHATSAPP",
          entidade: "envios_whatsapp",
          entidadeId: envio.id,
          dadosNovos: {
            ocorrenciaAlunoId: processo.id,
            responsavelId: vinculo.responsavel.id,
          },
          metadata,
        },
        tx,
      );
    });

    revalidatePath(`/disciplina/ocorrencias/${processo.ocorrenciaId}`);
    return { ok: true, url: urlWhatsapp(telefone, parsed.data.mensagem) };
  } catch (error) {
    console.error("[registrarEnvioWhatsappAction]", error);
    return { ok: false, erro: "Não foi possível registrar o envio." };
  }
}

const modeloSchema = z.object({
  modelo: z.string().trim().max(MODELO_WHATSAPP_MAX),
});

// Salva o modelo da mensagem do colegio ativo. Texto vazio = volta ao padrao.
export async function salvarModeloWhatsappAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(
    PERMISSIONS.DISCIPLINA_CATALOGOS_MANAGE,
  );
  const parsed = modeloSchema.safeParse({
    modelo: formData.get("restaurar") === "1" ? "" : formData.get("modelo") ?? "",
  });
  if (!parsed.success) {
    return actionError("O modelo pode ter até 2.000 caracteres.");
  }
  const novo = parsed.data.modelo.length > 0 ? parsed.data.modelo : null;

  try {
    const anterior = await prisma.colegio.findUniqueOrThrow({
      where: { id: context.colegioId },
      select: { modeloWhatsapp: true },
    });
    await prisma.$transaction(async (tx) => {
      await tx.colegio.update({
        where: { id: context.colegioId },
        data: { modeloWhatsapp: novo },
      });
      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "ALTERACAO_MODELO_WHATSAPP",
          entidade: "colegios",
          entidadeId: context.colegioId,
          dadosAnteriores: { modelo: anterior.modeloWhatsapp },
          dadosNovos: { modelo: novo },
          metadata: await getRequestMetadata(),
        },
        tx,
      );
    });
    revalidatePath("/disciplina/catalogos");
    return actionSuccess(
      novo ? "Modelo da mensagem salvo." : "Voltou ao modelo padrão.",
    );
  } catch (error) {
    console.error("[salvarModeloWhatsappAction]", error);
    return actionError("Não foi possível salvar o modelo.");
  }
}
