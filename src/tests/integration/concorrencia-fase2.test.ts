// Fase 2 (ADR-0001): duas pessoas fazendo a mesma coisa ao mesmo tempo, com as
// server actions reais e um Postgres de verdade.
import { describe, expect, it, vi } from "vitest";

const contexto = vi.hoisted(() => ({
  usuarioId: "",
  colegioId: "",
  permissoes: [] as string[],
  perfis: [] as string[],
}));

vi.mock("@/modules/rbac/services/rbac-service", () => ({
  requirePermission: async () => contexto,
  requireAnyPermission: async () => contexto,
}));
vi.mock("@/lib/http/request-metadata", () => ({
  getRequestMetadata: async () => ({}),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {}, notFound: () => {} }));

import { prisma } from "@/db/prisma";
import { idleActionState, type ActionState } from "@/lib/actions/action-state";
import { registrarDecisaoAction, revogarDecisaoAction } from "@/modules/disciplina/actions/decisao-actions";
import { registrarElogioAction } from "@/modules/disciplina/actions/elogio-actions";
import {
  arquivarOcorrenciaAction,
  enviarOcorrenciaAction,
  iniciarAveriguacaoAction,
} from "@/modules/disciplina/actions/ocorrencia-actions";
import {
  processarRestauracoesAction,
  registrarAjusteAction,
} from "@/modules/disciplina/actions/pontuacao-actions";
import {
  decidirReconsideracaoAction,
  solicitarReconsideracaoAction,
} from "@/modules/disciplina/actions/reconsideracao-actions";
import {
  anularSancaoAction,
  aplicarSancaoAction,
  retomarEfeitosSancaoAction,
  suspenderEfeitosSancaoAction,
} from "@/modules/disciplina/actions/sancao-actions";
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";

import { criarColegio, criarPerfil, criarUsuarioComPerfil } from "./helpers/factories";

const PESSOAS = 4;

function form(campos: Record<string, string>) {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  return dados;
}

type Acao = (s: ActionState, f: FormData) => Promise<ActionState>;

const chamar = (acao: Acao, campos: Record<string, string>) =>
  acao(idleActionState, form(campos));

// Varias pessoas clicando ao mesmo tempo.
const juntos = (acao: Acao, campos: Record<string, string>) =>
  Promise.all(Array.from({ length: PESSOAS }, () => chamar(acao, campos)));

const sucessos = (r: ActionState[]) => r.filter((x) => x.status === "success").length;

async function preparar(alunosQtd = 1) {
  const colegio = await criarColegio({ codigo: "CPM-F2" });
  const perfil = await criarPerfil("PERFIL-F2");
  const { usuario } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  contexto.usuarioId = usuario.id;
  contexto.colegioId = colegio.id;
  contexto.permissoes = Object.values(PERMISSIONS);
  contexto.perfis = [ROLE_CODES.ADMINISTRADOR];

  await prisma.tipoSancao.upsert({
    where: { codigo: "ADV-F2" },
    update: {},
    create: { codigo: "ADV-F2", nome: "Advertência", ordem: 901, impactoPontos: -0.5 },
  });
  const transgressao = await prisma.transgressao.upsert({
    where: { codigo: "T-F2" },
    update: {},
    create: { codigo: "T-F2", descricao: "Transgressão de teste", natureza: "LEVE" },
  });

  const alunos = [];
  for (let i = 0; i < alunosQtd; i += 1) {
    alunos.push(
      await prisma.aluno.create({
        data: { nome: `Aluno F2 ${i}`, vinculosColegio: { create: { colegioId: colegio.id } } },
      }),
    );
  }
  return { colegio, usuario, alunos, transgressao };
}

type Cenario = Awaited<ReturnType<typeof preparar>>;

async function emAnalise({ colegio, usuario, alunos, transgressao }: Cenario) {
  const ocorrencia = await prisma.ocorrencia.create({
    data: {
      colegioId: colegio.id,
      comunicanteId: usuario.id,
      dataOcorrencia: new Date("2026-12-16T11:00:00Z"),
      descricao: "Fato de teste da fase 2.",
      status: "EM_ANALISE",
      alunos: { create: alunos.map((a, i) => ({ alunoId: a.id, ordem: i + 1 })) },
    },
    include: { alunos: { orderBy: { ordem: "asc" } } },
  });
  for (const p of ocorrencia.alunos) {
    await prisma.enquadramentoDisciplinar.create({
      data: {
        ocorrenciaAlunoId: p.id,
        transgressaoId: transgressao.id,
        natureza: "LEVE",
        registradoPorId: usuario.id,
      },
    });
  }
  return ocorrencia;
}

const decidir = (ocorrenciaAlunoId: string) => ({
  ocorrenciaAlunoId,
  resultado: "PROCEDENTE",
  sancaoTipoCodigo: "ADV-F2",
  fundamentacao: "Fundamentação de teste suficientemente longa.",
});

async function comSancao(c: Cenario) {
  const ocorrencia = await emAnalise(c);
  const processo = ocorrencia.alunos[0];
  await chamar(registrarDecisaoAction, decidir(processo.id));
  const decisao = await prisma.decisao.findFirstOrThrow({
    where: { ocorrenciaAlunoId: processo.id },
  });
  await chamar(aplicarSancaoAction, { ocorrenciaAlunoId: processo.id, decisaoId: decisao.id });
  const sancao = await prisma.sancao.findFirstOrThrow({
    where: { ocorrenciaAlunoId: processo.id },
  });
  return { ocorrencia, processo, decisao, sancao };
}

async function saldo(alunoId: string) {
  const soma = await prisma.movimentoPontuacao.aggregate({
    where: { alunoId },
    _sum: { valor: true },
  });
  return Number(soma._sum.valor ?? 0);
}

describe("RNF-C2: uma decisao ativa por processo", () => {
  it("quatro decisoes simultaneas gravam uma so e gastam um so numero", async () => {
    const c = await preparar();
    const ocorrencia = await emAnalise(c);
    const r = await juntos(registrarDecisaoAction, decidir(ocorrencia.alunos[0].id));
    expect(sucessos(r)).toBe(1);
    expect(await prisma.decisao.count()).toBe(1);
    const contador = await prisma.sequenciaNumeracao.findFirstOrThrow({ where: { escopo: "DECISAO" } });
    expect(contador.valor).toBe(1);
  });

  it("decidir dois processos da mesma ocorrencia juntos deixa a ocorrencia DECIDIDA", async () => {
    const c = await preparar(2);
    for (let rodada = 0; rodada < 3; rodada += 1) {
      const ocorrencia = await emAnalise(c);
      await Promise.all(ocorrencia.alunos.map((p) => chamar(registrarDecisaoAction, decidir(p.id))));
      const fim = await prisma.ocorrencia.findUniqueOrThrow({ where: { id: ocorrencia.id } });
      expect(fim.status).toBe("DECIDIDA");
    }
  });
});

describe("RNF-C3: sancao aplicada uma vez", () => {
  it("quatro aplicacoes simultaneas lancam os pontos uma vez", async () => {
    const c = await preparar();
    const ocorrencia = await emAnalise(c);
    const processo = ocorrencia.alunos[0];
    await chamar(registrarDecisaoAction, decidir(processo.id));
    const decisao = await prisma.decisao.findFirstOrThrow();

    const r = await juntos(aplicarSancaoAction, {
      ocorrenciaAlunoId: processo.id,
      decisaoId: decisao.id,
    });

    expect(sucessos(r)).toBe(1);
    expect(await prisma.sancao.count()).toBe(1);
    expect(await saldo(c.alunos[0].id)).toBe(-0.5);
  });
});

describe("RNF-C4: pontos devolvidos uma vez", () => {
  it("quatro anulacoes simultaneas estornam uma vez", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    const r = await juntos(anularSancaoAction, {
      ocorrenciaAlunoId: processo.id,
      sancaoId: sancao.id,
      motivo: "Motivo de teste",
    });
    expect(sucessos(r)).toBe(1);
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });

  it("anular uma sancao SUSPENSA nao devolve os pontos de novo", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    const campos = { ocorrenciaAlunoId: processo.id, sancaoId: sancao.id, motivo: "Motivo de teste" };
    await chamar(suspenderEfeitosSancaoAction, campos);
    expect((await chamar(anularSancaoAction, campos)).status).toBe("success");
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });

  it("nao revoga decisao com sancao vigente", async () => {
    const c = await preparar();
    const { processo, decisao } = await comSancao(c);
    const r = await chamar(revogarDecisaoAction, {
      ocorrenciaAlunoId: processo.id,
      decisaoId: decisao.id,
    });
    expect(r.message).toContain("Anule a sanção");
    expect((await prisma.decisao.findUniqueOrThrow({ where: { id: decisao.id } })).revogadoEm).toBeNull();
  });
});

describe("RNF-C5: reconsideracao pedida e decidida uma vez", () => {
  const pedir = (sancaoId: string) => ({
    sancaoId,
    texto: "Pedido de reconsideração de teste.",
  });
  const indeferir = (reconsideracaoId: string) => ({
    reconsideracaoId,
    resultado: "INDEFERIR",
    parecer: "Parecer de teste longo.",
  });

  it("pedidos e despachos simultaneos tem um so efeito", async () => {
    const c = await preparar();
    const { sancao } = await comSancao(c);

    const pedidos = await juntos(solicitarReconsideracaoAction, pedir(sancao.id));
    expect(sucessos(pedidos)).toBe(1);
    expect(await saldo(c.alunos[0].id)).toBe(0);

    const pedido = await prisma.reconsideracao.findFirstOrThrow();
    const despachos = await juntos(decidirReconsideracaoAction, indeferir(pedido.id));
    expect(sucessos(despachos)).toBe(1);
    expect(await saldo(c.alunos[0].id)).toBe(-0.5);
  });

  it("indeferir nao ressuscita uma sancao anulada enquanto o pedido esperava", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    await chamar(solicitarReconsideracaoAction, pedir(sancao.id));
    await chamar(anularSancaoAction, {
      ocorrenciaAlunoId: processo.id,
      sancaoId: sancao.id,
      motivo: "Motivo de teste",
    });
    const pedido = await prisma.reconsideracao.findFirstOrThrow();

    await chamar(decidirReconsideracaoAction, indeferir(pedido.id));

    expect((await prisma.sancao.findUniqueOrThrow({ where: { id: sancao.id } })).status).toBe("ANULADA");
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });
});

describe("RNF-C4 e C5: pontos corretos quando as operacoes se cruzam", () => {
  const motivo = (ocorrenciaAlunoId: string, sancaoId: string) => ({
    ocorrenciaAlunoId,
    sancaoId,
    motivo: "Motivo de teste",
  });
  const envelhecer = (id: string) =>
    prisma.sancao.update({
      where: { id },
      data: { aplicadaEm: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000) },
    });

  it("deferir depois de retomar os efeitos devolve os pontos", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    await chamar(solicitarReconsideracaoAction, {
      sancaoId: sancao.id,
      texto: "Pedido de reconsideração de teste.",
    });
    await chamar(retomarEfeitosSancaoAction, motivo(processo.id, sancao.id));
    const pedido = await prisma.reconsideracao.findFirstOrThrow();
    await chamar(decidirReconsideracaoAction, {
      reconsideracaoId: pedido.id,
      resultado: "DEFERIR",
      parecer: "Parecer de teste longo.",
    });
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });

  it("anular depois da restauracao anual nao devolve de novo", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    await envelhecer(sancao.id);
    await processarRestauracoesAction();
    await chamar(anularSancaoAction, motivo(processo.id, sancao.id));
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });

  it("sancao suspensa nao e restaurada; anular depois mantem o saldo", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    await envelhecer(sancao.id);
    await chamar(suspenderEfeitosSancaoAction, motivo(processo.id, sancao.id));
    await processarRestauracoesAction();
    await chamar(anularSancaoAction, motivo(processo.id, sancao.id));
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });

  it("restauracao junto com anulacao devolve uma vez", async () => {
    const c = await preparar();
    const { processo, sancao } = await comSancao(c);
    await envelhecer(sancao.id);
    await Promise.all([
      processarRestauracoesAction(),
      chamar(anularSancaoAction, motivo(processo.id, sancao.id)),
    ]);
    expect(await saldo(c.alunos[0].id)).toBe(0);
  });
});

describe("RNF-C6: restauracao anual, ajuste e elogio nao duplicam", () => {
  it("quatro processamentos simultaneos restauram uma vez", async () => {
    const c = await preparar();
    const { sancao } = await comSancao(c);
    await prisma.sancao.update({
      where: { id: sancao.id },
      data: { aplicadaEm: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000) },
    });
    await Promise.all(Array.from({ length: PESSOAS }, () => processarRestauracoesAction()));
    expect(
      await prisma.movimentoPontuacao.count({ where: { origemTipo: "sancao_restauracao" } }),
    ).toBe(1);
  });

  it("clique repetido no ajuste lanca uma vez", async () => {
    const c = await preparar();
    const r = await juntos(registrarAjusteAction, {
      alunoId: c.alunos[0].id,
      valor: "0.5",
      motivo: "Ajuste de teste",
    });
    expect(sucessos(r)).toBe(1);
    expect(await saldo(c.alunos[0].id)).toBe(0.5);
  });

  it("clique repetido no elogio registra um", async () => {
    const c = await preparar();
    await prisma.tipoElogio.upsert({
      where: { codigo: "EL-F2" },
      update: {},
      create: { codigo: "EL-F2", nome: "Elogio", valorPontos: 0.2 },
    });
    const r = await juntos(registrarElogioAction, {
      alunoId: c.alunos[0].id,
      tipoElogioCodigo: "EL-F2",
      descricao: "Elogio de teste da fase 2.",
    });
    expect(sucessos(r)).toBe(1);
    expect(await prisma.elogio.count()).toBe(1);
  });
});

describe("RNF-C8: o historico importado continua valido", () => {
  it("aceita numero repetido sem sequencial e boletim compartilhado, mas nao numero gerado repetido", async () => {
    const c = await preparar(2);
    const primeira = await emAnalise(c);
    const segunda = await emAnalise(c);
    const [a, b] = primeira.alunos;
    const [x, y] = segunda.alunos;
    const marcar = (id: string, numeroSequencial: number | null) =>
      prisma.ocorrenciaAluno.update({
        where: { id },
        data: { numeroProcesso: "26C0586-01", numeroSequencial },
      });

    await marcar(a.id, null);
    await marcar(b.id, null);
    await marcar(x.id, 1);
    await expect(marcar(y.id, 2)).rejects.toThrow();

    const sancionar = async (ocorrenciaAlunoId: string, numeroPublicacao: string) => {
      await chamar(registrarDecisaoAction, decidir(ocorrenciaAlunoId));
      const decisao = await prisma.decisao.findFirstOrThrow({ where: { ocorrenciaAlunoId } });
      return prisma.sancao.create({
        data: {
          ocorrenciaAlunoId,
          decisaoId: decisao.id,
          tipoSancaoCodigo: "ADV-F2",
          impactoPontos: -0.5,
          numeroPublicacao,
          aplicadaPorId: c.usuario.id,
        },
      });
    };
    await sancionar(a.id, "BIC 1");
    await sancionar(b.id, "BIC 1");
    await sancionar(x.id, "CPM-F2-BI/2026/0001");
    await expect(sancionar(y.id, "CPM-F2-BI/2026/0001")).rejects.toThrow();
  });
});

describe("RNF-C7: comunicacao arquivada continua arquivada", () => {
  it("arquivar junto com enviar ou averiguar nao desfaz o arquivamento", async () => {
    const c = await preparar();
    for (let rodada = 0; rodada < 6; rodada += 1) {
      const ocorrencia = await prisma.ocorrencia.create({
        data: {
          colegioId: c.colegio.id,
          comunicanteId: c.usuario.id,
          dataOcorrencia: new Date("2026-12-16T11:00:00Z"),
          descricao: "Fato de teste da fase 2.",
          status: rodada % 2 === 0 ? "RASCUNHO" : "ENVIADA",
          alunos: { create: { alunoId: c.alunos[0].id, ordem: 1 } },
        },
      });
      const outra = rodada % 2 === 0 ? enviarOcorrenciaAction : iniciarAveriguacaoAction;
      const [arquivo] = await Promise.all([
        chamar(arquivarOcorrenciaAction, { id: ocorrencia.id, motivo: "Arquivamento de teste" }),
        outra(form({ id: ocorrencia.id })),
      ]);
      const fim = await prisma.ocorrencia.findUniqueOrThrow({ where: { id: ocorrencia.id } });
      if (arquivo.status === "success") {
        expect(fim.status).toBe("ARQUIVADA");
      }
    }
  });
});
