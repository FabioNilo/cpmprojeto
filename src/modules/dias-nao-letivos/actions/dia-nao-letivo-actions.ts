"use server";

import { revalidatePath } from "next/cache";

import { prisma } from "@/db/prisma";
import {
  actionError,
  actionSuccess,
  type ActionState,
} from "@/lib/actions/action-state";
import { lerCampoBahia } from "@/lib/datas";
import { isUniqueConstraintError } from "@/lib/db/prisma-errors";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import { nomeFeriadoPadrao } from "@/modules/disciplina/services/dias-letivos";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

import {
  criarDiaNaoLetivoSchema,
  removerDiaNaoLetivoSchema,
} from "../schemas/dia-nao-letivo-schema";

// Dias sem aula do colegio (usados para contar os dias letivos do afastamento
// cautelar). Quem gerencia anos letivos gerencia este calendario.
export async function criarDiaNaoLetivoAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.ANOS_LETIVOS_MANAGE);
  const parsed = criarDiaNaoLetivoSchema.safeParse({
    data: formData.get("data"),
    motivo: formData.get("motivo"),
  });
  if (!parsed.success) {
    return actionError(parsed.error.issues[0]?.message ?? "Confira os dados.");
  }
  if (!lerCampoBahia(parsed.data.data)) {
    return actionError("Data inválida.");
  }
  const feriado = nomeFeriadoPadrao(parsed.data.data);
  if (feriado) {
    return actionError(`Esse dia já é feriado (${feriado}) e não precisa ser cadastrado.`);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const dia = await tx.diaNaoLetivo.create({
        data: {
          colegioId: context.colegioId,
          data: new Date(`${parsed.data.data}T00:00:00.000Z`),
          motivo: parsed.data.motivo,
          criadoPorId: context.usuarioId,
        },
      });
      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "DIA_NAO_LETIVO_CRIADO",
          entidade: "dias_nao_letivos",
          entidadeId: dia.id,
          dadosNovos: { data: parsed.data.data, motivo: parsed.data.motivo },
          metadata: await getRequestMetadata(),
        },
        tx,
      );
    });
    revalidatePath("/anos-letivos");
    return actionSuccess("Dia não letivo cadastrado.");
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return actionError("Esse dia já está cadastrado.");
    }
    return actionError("Não foi possível cadastrar o dia.");
  }
}

export async function removerDiaNaoLetivoAction(
  formData: FormData,
): Promise<void> {
  const context = await requirePermission(PERMISSIONS.ANOS_LETIVOS_MANAGE);
  const parsed = removerDiaNaoLetivoSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return;

  const dia = await prisma.diaNaoLetivo.findFirst({
    where: { id: parsed.data.id, colegioId: context.colegioId },
  });
  if (!dia) return;

  await prisma.$transaction(async (tx) => {
    await tx.diaNaoLetivo.delete({ where: { id: dia.id } });
    await registerAudit(
      {
        usuarioId: context.usuarioId,
        colegioId: context.colegioId,
        acao: "DIA_NAO_LETIVO_REMOVIDO",
        entidade: "dias_nao_letivos",
        entidadeId: dia.id,
        dadosAnteriores: {
          data: dia.data.toISOString().slice(0, 10),
          motivo: dia.motivo,
        },
        metadata: await getRequestMetadata(),
      },
      tx,
    );
  });
  revalidatePath("/anos-letivos");
}
