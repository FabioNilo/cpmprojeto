import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { prisma } from "@/db/prisma";
import { renderizarComunicacoes } from "@/lib/pdf/comunicacao-documento";
import {
  carregarComunicacoes,
  listarParaImpressao,
} from "@/modules/disciplina/queries/comunicacoes-impressao";
import {
  escopoOcorrencia,
  filtroAnexoLegivel,
} from "@/modules/disciplina/services/escopo-acesso";
import { ROLE_PERMISSION_MATRIX } from "@/modules/rbac/role-permission-matrix";

import {
  criarColegio,
  criarPerfil,
  criarUsuarioComPerfil,
} from "./helpers/factories";

async function cenario() {
  const colegio = await criarColegio();
  const perfil = await criarPerfil("MILITAR");
  const { usuario: autor } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  const { usuario: outro } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  const aluno = await prisma.aluno.create({ data: { nome: "Aluno Teste" } });

  const criar = async (
    status: "RASCUNHO" | "ENVIADA" | "ARQUIVADA",
    numero: string | null,
  ) => {
    const ocorrencia = await prisma.ocorrencia.create({
      data: {
        colegioId: colegio.id,
        comunicanteId: autor.id,
        status,
        dataOcorrencia: new Date("2026-12-01T13:00:00Z"),
        descricao: "Fato de teste para impressao.",
        alunos: {
          create: { alunoId: aluno.id, ordem: 1, numeroProcesso: numero },
        },
      },
      include: { alunos: true },
    });
    return { ocorrenciaId: ocorrencia.id, processoId: ocorrencia.alunos[0].id };
  };

  const enviada = await criar("ENVIADA", "T/2026/0001");
  const arquivada = await criar("ARQUIVADA", "T/2026/0002");
  await criar("RASCUNHO", null);

  const anexo = await prisma.anexo.create({
    data: {
      colegioId: colegio.id,
      ocorrenciaId: enviada.ocorrenciaId,
      nomeArquivo: "a.pdf",
      contentType: "application/pdf",
      tamanhoBytes: 1,
      storagePath: "teste/a.pdf",
      enviadoPorId: autor.id,
    },
  });

  const contexto = (usuarioId: string) => ({
    usuarioId,
    colegioId: colegio.id,
    permissoes: ROLE_PERMISSION_MATRIX.MILITAR,
  });
  return {
    colegio,
    enviada,
    arquivada,
    anexo,
    doAutor: contexto(autor.id),
    deOutro: contexto(outro.id),
  };
}

describe("impressao de comunicacoes", () => {
  it("lista sem rascunho e so mostra arquivada quando pedida", async () => {
    const c = await cenario();
    const escopo = escopoOcorrencia(c.doAutor);

    const padrao = await listarParaImpressao(escopo, c.colegio.id, {});
    expect(padrao.map((p) => p.numeroProcesso)).toEqual(["T/2026/0001"]);

    const arquivadas = await listarParaImpressao(escopo, c.colegio.id, {
      status: "ARQUIVADA",
    });
    expect(arquivadas.map((p) => p.numeroProcesso)).toEqual(["T/2026/0002"]);

    const foraDoPeriodo = await listarParaImpressao(escopo, c.colegio.id, {
      inicio: new Date("2026-12-02T03:00:00Z"),
    });
    expect(foraDoPeriodo).toEqual([]);

    const outraTurma = await listarParaImpressao(escopo, c.colegio.id, {
      serie: "9º FUN",
      sala: "B",
    });
    expect(outraTurma).toEqual([]);
  });

  it("gera um PDF com uma folha por processo", async () => {
    const c = await cenario();
    const dados = await carregarComunicacoes(
      [c.enviada.processoId, c.arquivada.processoId],
      escopoOcorrencia(c.doAutor),
    );
    const pdf = await PDFDocument.load(await renderizarComunicacoes(dados));
    expect(pdf.getPageCount()).toBe(2);
  });

  it("outro militar nao lista, nao imprime e nao abre o anexo", async () => {
    const c = await cenario();
    const escopo = escopoOcorrencia(c.deOutro);

    expect(await listarParaImpressao(escopo, c.colegio.id, {})).toEqual([]);
    expect(await carregarComunicacoes([c.enviada.processoId], escopo)).toEqual(
      [],
    );
    const abrir = (ctx: typeof c.doAutor) =>
      prisma.anexo.findFirst({
        where: { id: c.anexo.id, ...filtroAnexoLegivel(ctx) },
      });
    expect(await abrir(c.deOutro)).toBeNull();
    expect(await abrir(c.doAutor)).not.toBeNull();
  });
});
