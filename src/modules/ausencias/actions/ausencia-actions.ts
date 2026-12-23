"use server";

import { createHash, randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { prisma } from "@/db/prisma";
import {
  actionError,
  actionSuccess,
  type ActionState,
} from "@/lib/actions/action-state";
import { getRequestMetadata } from "@/lib/http/request-metadata";
import { nomeSeguro } from "@/lib/storage/nome-arquivo";
import {
  removerObjeto,
  storageConfigurado,
  uploadObjeto,
} from "@/lib/storage/storage";
import { registerAudit } from "@/modules/auditoria/services/audit-service";
import { TAMANHO_MAX_ANEXO } from "@/modules/disciplina/schemas/anexo-schemas";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { bloquearConflitoDeInteresse } from "@/modules/disciplina/services/conflito-interesse-guard";
import { requirePermission } from "@/modules/rbac/services/rbac-service";

import {
  construirNotificacaoRespostaAusencia,
  descreverPeriodo,
  hojeBahia,
  MAX_ANEXOS_AUSENCIA,
  MOTIVO_MAX,
  MOTIVO_MIN,
  parseDataISO,
  podeAnalisarAviso,
  TIPOS_AUSENCIA,
  validarAviso,
} from "../services/ausencia-rules";

// Atestado/relatorio: PDF ou foto.
const TIPOS_ARQUIVO_AUSENCIA = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];

const informarSchema = z.object({
  alunoId: z.string().uuid(),
  tipo: z.enum(TIPOS_AUSENCIA),
  dataInicio: z.string(),
  dataFim: z.string().optional(),
  horaChegada: z.string().optional(),
  motivo: z.string().trim().min(MOTIVO_MIN).max(MOTIVO_MAX),
});

const vazioParaUndefined = (v: FormDataEntryValue | null) =>
  typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;

export async function informarAusenciaAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.AUSENCIAS_INFORMAR);
  const parsed = informarSchema.safeParse({
    alunoId: formData.get("alunoId"),
    tipo: formData.get("tipo"),
    dataInicio: formData.get("dataInicio"),
    dataFim: vazioParaUndefined(formData.get("dataFim")),
    horaChegada: vazioParaUndefined(formData.get("horaChegada")),
    motivo: formData.get("motivo"),
  });
  if (!parsed.success) {
    const motivoCurto = parsed.error.issues.some((i) => i.path[0] === "motivo");
    return actionError(
      motivoCurto
        ? `Explique o motivo (de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres).`
        : "Confira o aluno, o tipo e a data.",
    );
  }
  const dados = parsed.data;
  const dataInicio = parseDataISO(dados.dataInicio);
  const dataFim =
    dados.tipo === "FALTA" && dados.dataFim ? parseDataISO(dados.dataFim) : null;
  if (!dataInicio || (dados.tipo === "FALTA" && dados.dataFim && !dataFim)) {
    return actionError("Data inválida.");
  }
  const horaChegada = dados.tipo === "ATRASO" ? dados.horaChegada ?? null : null;
  const erroPeriodo = validarAviso(
    { tipo: dados.tipo, dataInicio, dataFim, horaChegada },
    hojeBahia(),
  );
  if (erroPeriodo) {
    return actionError(erroPeriodo);
  }

  const arquivos = formData
    .getAll("arquivos")
    .filter((a): a is File => a instanceof File && a.size > 0);
  if (arquivos.length > MAX_ANEXOS_AUSENCIA) {
    return actionError(`Envie no máximo ${MAX_ANEXOS_AUSENCIA} arquivos.`);
  }
  for (const a of arquivos) {
    if (a.size > TAMANHO_MAX_ANEXO) {
      return actionError(`"${a.name}" passa de 10 MB.`);
    }
    if (!TIPOS_ARQUIVO_AUSENCIA.includes(a.type)) {
      return actionError(`"${a.name}": envie PDF ou foto (JPG, PNG).`);
    }
  }
  if (arquivos.length > 0 && !storageConfigurado()) {
    return actionError(
      "O envio de arquivos está indisponível no momento. Envie sem anexo ou tente mais tarde.",
    );
  }

  // O aluno tem de ser filho deste responsavel e do colegio ativo.
  const vinculo = await prisma.alunoResponsavel.findFirst({
    where: {
      alunoId: dados.alunoId,
      responsavel: { usuarioId: context.usuarioId },
      aluno: { vinculosColegio: { some: { colegioId: context.colegioId } } },
    },
    select: { responsavelId: true },
  });
  if (!vinculo) {
    return actionError("Aluno não encontrado entre os seus filhos.");
  }

  const enviados: string[] = [];
  try {
    const anexos: {
      nome: string;
      storagePath: string;
      hash: string;
      contentType: string;
      tamanho: number;
    }[] = [];
    for (const a of arquivos) {
      const buffer = await a.arrayBuffer();
      const hash = createHash("sha256").update(new Uint8Array(buffer)).digest("hex");
      const nome = nomeSeguro(a.name);
      const storagePath = `${context.colegioId}/ausencias/${randomUUID()}-${nome}`;
      await uploadObjeto(storagePath, buffer, a.type);
      enviados.push(storagePath);
      anexos.push({ nome, storagePath, hash, contentType: a.type, tamanho: a.size });
    }

    const metadata = await getRequestMetadata();
    await prisma.$transaction(async (tx) => {
      const aviso = await tx.avisoAusencia.create({
        data: {
          colegioId: context.colegioId,
          alunoId: dados.alunoId,
          responsavelId: vinculo.responsavelId,
          tipo: dados.tipo,
          dataInicio,
          dataFim,
          horaChegada,
          motivo: dados.motivo,
        },
      });
      if (anexos.length > 0) {
        await tx.anexo.createMany({
          data: anexos.map((a) => ({
            colegioId: context.colegioId,
            avisoAusenciaId: aviso.id,
            categoria: "AUSENCIA" as const,
            origem: "UPLOAD" as const,
            nomeArquivo: a.nome,
            contentType: a.contentType,
            tamanhoBytes: a.tamanho,
            storagePath: a.storagePath,
            hash: a.hash,
            enviadoPorId: context.usuarioId,
          })),
        });
      }
      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "AVISO_AUSENCIA",
          entidade: "avisos_ausencia",
          entidadeId: aviso.id,
          dadosNovos: {
            alunoId: dados.alunoId,
            tipo: dados.tipo,
            anexos: anexos.length,
          },
          metadata,
        },
        tx,
      );
    });
  } catch (error) {
    console.error("[informarAusenciaAction]", error);
    // Nao deixa arquivo orfao no bucket se o registro falhou.
    await Promise.allSettled(enviados.map((p) => removerObjeto(p)));
    return actionError("Não foi possível enviar o aviso. Tente novamente.");
  }

  revalidatePath("/meus-filhos");
  redirect("/meus-filhos?ausencia=enviada");
}

const analisarSchema = z
  .object({
    avisoId: z.string().uuid(),
    resultado: z.enum(["ACEITA", "NAO_ACEITA"]),
    parecer: z.string().trim().max(2000),
  })
  .refine((v) => v.resultado === "ACEITA" || v.parecer.length >= 5, {
    message: "PARECER_OBRIGATORIO",
  });

export async function analisarAusenciaAction(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requirePermission(PERMISSIONS.AUSENCIAS_ANALISAR);
  const parsed = analisarSchema.safeParse({
    avisoId: formData.get("avisoId"),
    resultado: formData.get("resultado"),
    parecer: formData.get("parecer") ?? "",
  });
  if (!parsed.success) {
    return actionError(
      parsed.error.issues.some((i) => i.message === "PARECER_OBRIGATORIO")
        ? "Explique ao responsável por que não foi aceita (parecer)."
        : "Confira o resultado e o parecer.",
    );
  }
  const { avisoId, resultado } = parsed.data;
  const parecer = parsed.data.parecer.length > 0 ? parsed.data.parecer : null;

  // Conflito de interesse (PM-pai em modo servico): nao analisa aviso do filho.
  if ((context.alunosImpedidos ?? []).length > 0) {
    const avisoDoAluno = await prisma.avisoAusencia.findFirst({
      where: { id: avisoId, colegioId: context.colegioId },
      select: { alunoId: true },
    });
    if (avisoDoAluno) {
      const conflito = await bloquearConflitoDeInteresse(context, {
        alunoIds: [avisoDoAluno.alunoId],
      });
      if (conflito) return conflito;
    }
  }

  try {
    const metadata = await getRequestMetadata();
    const ok = await prisma.$transaction(async (tx) => {
      const aviso = await tx.avisoAusencia.findFirst({
        where: { id: avisoId, colegioId: context.colegioId },
        select: {
          id: true,
          status: true,
          tipo: true,
          dataInicio: true,
          dataFim: true,
          horaChegada: true,
          responsavelId: true,
          aluno: { select: { nome: true } },
        },
      });
      if (!aviso) {
        throw new Error("AVISO_NAO_ENCONTRADO");
      }
      if (!podeAnalisarAviso(aviso.status)) {
        return false;
      }
      // Condicional no status: duas analises ao mesmo tempo nao sobrescrevem.
      const { count } = await tx.avisoAusencia.updateMany({
        where: { id: aviso.id, status: "PENDENTE" },
        data: {
          status: resultado,
          parecer,
          analisadoPorId: context.usuarioId,
          analisadoEm: new Date(),
        },
      });
      if (count === 0) {
        return false;
      }
      const { titulo, mensagem } = construirNotificacaoRespostaAusencia({
        tipo: aviso.tipo,
        status: resultado,
        alunoNome: aviso.aluno.nome,
        periodo: descreverPeriodo(aviso),
      });
      await tx.notificacaoResponsavel.create({
        data: {
          responsavelId: aviso.responsavelId,
          colegioId: context.colegioId,
          tipo: "RESPOSTA_AUSENCIA",
          titulo,
          mensagem: parecer ? `${mensagem} Parecer: ${parecer}` : mensagem,
          criadoPorId: context.usuarioId,
        },
      });
      await registerAudit(
        {
          usuarioId: context.usuarioId,
          colegioId: context.colegioId,
          acao: "ANALISE_AUSENCIA",
          entidade: "avisos_ausencia",
          entidadeId: aviso.id,
          dadosNovos: { resultado, parecer },
          metadata,
        },
        tx,
      );
      return true;
    });
    if (!ok) {
      return actionError("Este aviso já foi analisado.");
    }
    revalidatePath("/disciplina/ausencias");
    return actionSuccess(
      resultado === "ACEITA"
        ? "Aceita. O responsável foi avisado no portal."
        : "Não aceita. O responsável foi avisado no portal.",
    );
  } catch (error) {
    if (error instanceof Error && error.message === "AVISO_NAO_ENCONTRADO") {
      return actionError("Aviso não encontrado no colégio ativo.");
    }
    console.error("[analisarAusenciaAction]", error);
    return actionError("Não foi possível registrar a análise.");
  }
}
