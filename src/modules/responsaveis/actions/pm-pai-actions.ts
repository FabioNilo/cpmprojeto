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
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

const schema = z.object({
  usuarioId: z.string().uuid(),
  matriculaAluno: z.string().trim().min(1).max(40),
  parentesco: z
    .string()
    .trim()
    .max(80)
    .transform((v) => (v.length === 0 ? undefined : v)),
});

// Liga um militar (usuario de servico do colegio) como responsavel de um aluno:
// a MESMA conta passa a ter os dois modos de entrada. Nao cria credencial nova.
export async function vincularMilitarComoResponsavelAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.RESPONSAVEIS_MANAGE);
  const parsed = schema.safeParse({
    usuarioId: formData.get("usuarioId"),
    matriculaAluno: formData.get("matriculaAluno"),
    parentesco: formData.get("parentesco") ?? "",
  });
  if (!parsed.success) {
    return actionError("Confira o militar e a matrícula do aluno.");
  }

  try {
    const metadata = await getRequestMetadata();
    await prisma.$transaction(async (tx) => {
      const vinculo = await tx.usuarioColegio.findFirst({
        where: {
          usuarioId: parsed.data.usuarioId,
          colegioId: context.colegioId,
          ativo: true,
          usuario: { ativo: true },
        },
        select: {
          id: true,
          perfis: { select: { perfil: { select: { codigo: true } } } },
        },
      });
      if (!vinculo) throw new Error("MILITAR_FORA_DO_COLEGIO");

      const codigos = vinculo.perfis.map((p) => p.perfil.codigo);
      // Conta administrativa nao vira PM-pai por aqui.
      if (
        codigos.includes(ROLE_CODES.ADMINISTRADOR) ||
        codigos.length === 0
      ) {
        throw new Error("PERFIL_NAO_ELEGIVEL");
      }

      const aluno = await tx.aluno.findFirst({
        where: {
          matriculaGeral: parsed.data.matriculaAluno,
          vinculosColegio: { some: { colegioId: context.colegioId } },
        },
        select: { id: true, nome: true },
      });
      if (!aluno) throw new Error("ALUNO_NAO_ENCONTRADO");

      const responsavel = await tx.responsavel.upsert({
        where: { usuarioId: parsed.data.usuarioId },
        update: {},
        create: { usuarioId: parsed.data.usuarioId },
      });

      await tx.alunoResponsavel.upsert({
        where: {
          alunoId_responsavelId: {
            alunoId: aluno.id,
            responsavelId: responsavel.id,
          },
        },
        update: { parentesco: parsed.data.parentesco },
        create: {
          alunoId: aluno.id,
          responsavelId: responsavel.id,
          parentesco: parsed.data.parentesco,
        },
      });

      const perfilResponsavel = await tx.perfil.findUniqueOrThrow({
        where: { codigo: ROLE_CODES.RESPONSAVEL },
        select: { id: true },
      });
      await tx.usuarioColegioPerfil.upsert({
        where: {
          usuarioColegioId_perfilId: {
            usuarioColegioId: vinculo.id,
            perfilId: perfilResponsavel.id,
          },
        },
        update: {},
        create: {
          usuarioColegioId: vinculo.id,
          perfilId: perfilResponsavel.id,
        },
      });

      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "VINCULO_PM_PAI",
          entidade: "responsaveis",
          entidadeId: responsavel.id,
          dadosNovos: {
            usuarioId: parsed.data.usuarioId,
            alunoId: aluno.id,
            parentesco: parsed.data.parentesco ?? null,
          },
          metadata,
        },
        tx,
      );
    });

    revalidatePath("/responsaveis/pm-pai");
    return actionSuccess(
      "Vínculo criado. Na próxima entrada o militar escolhe entre serviço e responsável.",
    );
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "MILITAR_FORA_DO_COLEGIO")
        return actionError("Militar não encontrado neste colégio.");
      if (error.message === "PERFIL_NAO_ELEGIVEL")
        return actionError("Este usuário não pode ser vinculado como PM-pai.");
      if (error.message === "ALUNO_NAO_ENCONTRADO")
        return actionError("Aluno não encontrado pela matrícula neste colégio.");
    }
    return actionError("Não foi possível criar o vínculo.");
  }
}
