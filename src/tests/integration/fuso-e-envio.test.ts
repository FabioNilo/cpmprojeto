// Fase 1 (docs/PLANO-2026-12.md): as server actions reais, com o processo em
// UTC como em producao.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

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
import { formatarData, formatarDataHora, paraCampoDataHora } from "@/lib/datas";
import { idleActionState } from "@/lib/actions/action-state";
import {
  createOcorrenciaAction,
  enviarOcorrenciaAction,
  updateOcorrenciaAction,
} from "@/modules/disciplina/actions/ocorrencia-actions";
import { transferAlunoSchema } from "@/modules/alunos/schemas/aluno-schema";
import { buildAuditoriaWhere } from "@/modules/auditoria/queries/list-auditoria";
import { determinarAfastamentoSchema } from "@/modules/disciplina/schemas/d8-schemas";
import { PERMISSIONS } from "@/modules/rbac/permissions";

import { criarColegio, criarPerfil, criarUsuarioComPerfil } from "./helpers/factories";

const tzOriginal = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = tzOriginal;
});
afterEach(() => {
  vi.useRealTimers();
});

async function preparar(alunosQtd = 1) {
  const colegio = await criarColegio({ codigo: "CPM-F1" });
  const perfil = await criarPerfil("PERFIL-F1");
  const { usuario } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  contexto.usuarioId = usuario.id;
  contexto.colegioId = colegio.id;
  contexto.permissoes = Object.values(PERMISSIONS);

  const alunos = [];
  for (let i = 0; i < alunosQtd; i += 1) {
    const usuarioResp = await prisma.usuario.create({
      data: { nome: `Resp ${i}`, username: `resp-f1-${i}`, passwordHash: "x" },
    });
    const responsavel = await prisma.responsavel.create({
      data: { usuarioId: usuarioResp.id },
    });
    const aluno = await prisma.aluno.create({
      data: {
        nome: `Aluno ${i}`,
        vinculosColegio: { create: { colegioId: colegio.id } },
        responsaveis: { create: { responsavelId: responsavel.id } },
      },
    });
    alunos.push(aluno);
  }
  return { colegio, usuario, alunos };
}

type Cenario = Awaited<ReturnType<typeof preparar>>;

async function criarRascunho({ colegio, usuario, alunos }: Cenario) {
  return prisma.ocorrencia.create({
    data: {
      colegioId: colegio.id,
      comunicanteId: usuario.id,
      dataOcorrencia: new Date("2026-12-16T11:00:00Z"),
      descricao: "Fato de teste da fase 1.",
      alunos: {
        create: alunos.map((a, i) => ({ alunoId: a.id, ordem: i + 1 })),
      },
    },
  });
}

function enviar(id: string) {
  const form = new FormData();
  form.set("id", id);
  return enviarOcorrenciaAction(form);
}

describe("RNF-C1: envio nao duplica", () => {
  it("dois a quatro envios simultaneos geram um bloco de numeros e um aviso por responsavel", async () => {
    const cenario = await preparar(2);
    for (let rodada = 1; rodada <= 3; rodada += 1) {
      const rascunho = await criarRascunho(cenario);
      await Promise.all(Array.from({ length: rodada + 1 }, () => enviar(rascunho.id)));

      const envios = await prisma.auditoria.findMany({
        where: { acao: "ENVIO_OCORRENCIA", entidadeId: rascunho.id },
      });
      expect(envios).toHaveLength(1);
      const avisos = await prisma.notificacaoResponsavel.count({
        where: { ocorrenciaAluno: { ocorrenciaId: rascunho.id } },
      });
      expect(avisos).toBe(2);
    }
    const contador = await prisma.sequenciaNumeracao.findFirstOrThrow({
      where: { escopo: "OCORRENCIA" },
    });
    expect(contador.valor).toBe(6);
  });

  it("comunicacoes diferentes enviadas juntas recebem numeros seguidos, sem repetir", async () => {
    const cenario = await preparar(1);
    const rascunhos = [];
    for (let i = 0; i < 5; i += 1) rascunhos.push(await criarRascunho(cenario));

    await Promise.all(rascunhos.map((r) => enviar(r.id)));

    const enviadas = await prisma.ocorrencia.findMany({
      select: { sequencial: true, status: true },
      orderBy: { sequencial: "asc" },
    });
    expect(enviadas.map((o) => o.sequencial)).toEqual([1, 2, 3, 4, 5]);
    expect(enviadas.every((o) => o.status === "ENVIADA")).toBe(true);
  });

  it("enviar de novo uma comunicacao ja enviada nao muda nada", async () => {
    const cenario = await preparar(1);
    const rascunho = await criarRascunho(cenario);
    await enviar(rascunho.id);
    const antes = await prisma.ocorrencia.findUniqueOrThrow({ where: { id: rascunho.id } });
    await enviar(rascunho.id);
    const depois = await prisma.ocorrencia.findUniqueOrThrow({ where: { id: rascunho.id } });
    expect(depois.numero).toBe(antes.numero);
    expect(depois.enviadaEm).toEqual(antes.enviadaEm);
  });
});

describe("RNF-F1 e RNF-F3 nas actions", () => {
  it("RNF-F1: envio em 31/12 as 23h de Salvador usa o ano corrente", async () => {
    const cenario = await preparar(1);
    const rascunho = await criarRascunho(cenario);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-01T02:00:00Z"));

    await enviar(rascunho.id);

    const enviada = await prisma.ocorrencia.findUniqueOrThrow({ where: { id: rascunho.id } });
    expect(enviada.anoNumeracao).toBe(2026);
    expect(enviada.numero).toBe("CPM-F1/2026/0001");
  });

  it("RNF-F3: 08:00 digitado grava 11:00Z e aparece 08:00", async () => {
    const { alunos } = await preparar(1);
    const form = new FormData();
    form.set("tipo", "DISCIPLINAR");
    form.set("dataOcorrencia", "2026-12-16T08:00");
    form.set("local", "Patio");
    form.set("materia", "");
    form.set("motivoSugeridoId", "");
    form.set("descricao", "Fato ocorrido as oito horas.");
    form.append("alunoIds", alunos[0].id);

    await createOcorrenciaAction(idleActionState, form);

    const criada = await prisma.ocorrencia.findFirstOrThrow();
    expect(criada.dataOcorrencia.toISOString()).toBe("2026-12-16T11:00:00.000Z");
    expect(formatarDataHora(criada.dataOcorrencia)).toBe("16/12/2026, 08:00");
  });
});

describe("RNF-F3: editar nao desloca o horario", () => {
  it("salvar a edicao com o valor que a tela mostra mantem o mesmo instante", async () => {
    const cenario = await preparar(1);
    const rascunho = await criarRascunho(cenario);
    const form = new FormData();
    form.set("id", rascunho.id);
    form.set("tipo", "DISCIPLINAR");
    form.set("dataOcorrencia", paraCampoDataHora(rascunho.dataOcorrencia));
    form.set("local", "");
    form.set("materia", "");
    form.set("descricao", "Fato de teste, texto revisado.");

    await updateOcorrenciaAction(idleActionState, form);

    const salva = await prisma.ocorrencia.findUniqueOrThrow({ where: { id: rascunho.id } });
    expect(salva.descricao).toBe("Fato de teste, texto revisado.");
    expect(salva.dataOcorrencia).toEqual(rascunho.dataOcorrencia);
  });
});

describe("RNF-F2 e RNF-F3 nos filtros e nos demais formularios", () => {
  it("RNF-F2: filtro De/Ate da auditoria usa o dia da Bahia", async () => {
    const { colegio } = await preparar(0);
    const horas = [
      "2026-12-16T02:59:59Z", // 15/12 23:59 em Salvador
      "2026-12-16T03:00:00Z", // 16/12 00:00
      "2026-12-17T02:59:59Z", // 16/12 23:59
      "2026-12-17T03:00:00Z", // 17/12 00:00
    ];
    await prisma.auditoria.createMany({
      data: horas.map((h) => ({ acao: "TESTE", colegioId: colegio.id, dataHora: new Date(h) })),
    });

    const linhas = await prisma.auditoria.findMany({
      where: buildAuditoriaWhere(colegio.id, {
        acao: "TESTE",
        de: "2026-12-16",
        ate: "2026-12-16",
        pagina: 1,
      }),
      orderBy: { dataHora: "asc" },
    });

    expect(linhas.map((l) => l.dataHora.toISOString())).toEqual([
      "2026-12-16T03:00:00.000Z",
      "2026-12-17T02:59:59.000Z",
    ]);
  });

  it("RNF-F3: inicio do afastamento e data da transferencia ficam no dia escolhido", () => {
    const afastamento = determinarAfastamentoSchema.parse({
      ocorrenciaAlunoId: "3f0e18d5-e8a9-4a03-b938-18f00d6083db",
      justificativa: "Justificativa de teste longa.",
      inicioEm: "2026-12-16",
    });
    const transferencia = transferAlunoSchema.parse({
      alunoId: "3f0e18d5-e8a9-4a03-b938-18f00d6083db",
      destinoColegioId: "3f0e18d5-e8a9-4a03-b938-18f00d6083db",
      destinoTurmaId: "",
      numero: "",
      dataTransferencia: "2026-12-16",
      motivo: "",
    });
    for (const data of [afastamento.inicioEm, transferencia.dataTransferencia]) {
      expect(data.toISOString()).toBe("2026-12-16T03:00:00.000Z");
      expect(formatarData(data)).toBe("16/12/2026");
    }
  });
});

describe("migration 20261216090000_corrige_fuso_datas", () => {
  const sql = readFileSync(
    join(process.cwd(), "prisma/migrations/20261216090000_corrige_fuso_datas/migration.sql"),
    "utf8",
  );

  async function aplicar() {
    const comandos = sql
      .split("\n")
      .filter((linha) => !linha.startsWith("--"))
      .join("\n")
      .split(";")
      .map((c) => c.trim())
      .filter(Boolean);
    for (const comando of comandos) await prisma.$executeRawUnsafe(comando);
  }

  it("RNF-F3: corrige formulario e datas sem hora, preserva o resto e guarda o valor antigo", async () => {
    const { colegio, usuario, alunos } = await preparar(1);
    const criar = (data: string, enviadaEm?: string) =>
      prisma.ocorrencia.create({
        data: {
          colegioId: colegio.id,
          comunicanteId: usuario.id,
          descricao: "Registro antigo.",
          dataOcorrencia: new Date(data),
          enviadaEm: enviadaEm ? new Date(enviadaEm) : null,
        },
      });
    const doFormulario = await criar("2026-12-01T08:00:00Z", "2026-12-01T12:34:56.789Z");
    const formularioMeiaNoite = await criar("2026-12-01T00:00:00Z");
    const importada = await criar("2025-03-06T00:00:00Z", "2025-03-06T00:00:00Z");
    const jaCerta = await criar("2025-03-06T03:00:00Z");
    // Registrada por um servidor local no fuso da Bahia: ja esta certa.
    const doServidorLocal = await criar("2026-09-01T11:23:00Z");
    await prisma.auditoria.create({
      data: {
        acao: "CRIACAO_OCORRENCIA",
        entidade: "ocorrencias",
        entidadeId: doServidorLocal.id,
        ip: "::1",
      },
    });
    for (const o of [doFormulario, formularioMeiaNoite]) {
      await prisma.auditoria.create({
        data: {
          acao: "CRIACAO_OCORRENCIA",
          entidade: "ocorrencias",
          entidadeId: o.id,
          ip: "187.68.198.100",
        },
      });
    }
    const vinculo = await prisma.alunoVinculoColegio.findFirstOrThrow({
      where: { alunoId: alunos[0].id },
    });
    await prisma.alunoVinculoColegio.update({
      where: { id: vinculo.id },
      data: { dataEntrada: new Date("2026-02-10T00:00:00Z") },
    });

    await prisma.ocorrencia.update({
      where: { id: importada.id },
      data: { encerradaEm: new Date("2026-08-20T00:00:00Z") },
    });
    await prisma.alunoVinculoColegio.update({
      where: { id: vinculo.id },
      data: { dataSaida: new Date("2026-09-10T00:00:00Z") },
    });
    const processo = await prisma.ocorrenciaAluno.create({
      data: { ocorrenciaId: importada.id, alunoId: alunos[0].id, ordem: 1 },
    });
    const afastamento = await prisma.afastamentoCautelar.create({
      data: {
        ocorrenciaAlunoId: processo.id,
        colegioId: colegio.id,
        justificativa: "Afastamento antigo de teste.",
        diasIniciais: 3,
        inicioEm: new Date("2026-12-01T00:00:00Z"),
        fimPrevisto: new Date("2026-12-04T00:00:00Z"),
        fimProrrogado: new Date("2026-12-07T00:00:00Z"),
        determinadoPorId: usuario.id,
      },
    });

    await aplicar();

    const afastado = await prisma.afastamentoCautelar.findUniqueOrThrow({
      where: { id: afastamento.id },
    });
    expect(
      [afastado.inicioEm, afastado.fimPrevisto, afastado.fimProrrogado].map((d) =>
        d?.toISOString(),
      ),
    ).toEqual([
      "2026-12-01T03:00:00.000Z",
      "2026-12-04T03:00:00.000Z",
      "2026-12-07T03:00:00.000Z",
    ]);
    const encerrada = await prisma.ocorrencia.findUniqueOrThrow({
      where: { id: importada.id },
    });
    expect(encerrada.encerradaEm?.toISOString()).toBe("2026-08-20T03:00:00.000Z");

    const ler = async (id: string) => {
      const o = await prisma.ocorrencia.findUniqueOrThrow({ where: { id } });
      return [o.dataOcorrencia.toISOString(), o.enviadaEm?.toISOString() ?? null];
    };
    expect(await ler(doFormulario.id)).toEqual([
      "2026-12-01T11:00:00.000Z",
      "2026-12-01T12:34:56.789Z",
    ]);
    // Cai nas duas regras, mas so anda 3 horas uma vez.
    expect((await ler(formularioMeiaNoite.id))[0]).toBe("2026-12-01T03:00:00.000Z");
    expect(await ler(importada.id)).toEqual([
      "2025-03-06T03:00:00.000Z",
      "2025-03-06T03:00:00.000Z",
    ]);
    expect((await ler(jaCerta.id))[0]).toBe("2025-03-06T03:00:00.000Z");
    expect((await ler(doServidorLocal.id))[0]).toBe("2026-09-01T11:23:00.000Z");
    const vinculoDepois = await prisma.alunoVinculoColegio.findUniqueOrThrow({
      where: { id: vinculo.id },
    });
    expect(vinculoDepois.dataEntrada?.toISOString()).toBe("2026-02-10T03:00:00.000Z");
    expect(vinculoDepois.dataSaida?.toISOString()).toBe("2026-09-10T03:00:00.000Z");

    const copias = await prisma.auditoria.findMany({ where: { acao: "CORRECAO_FUSO" } });
    expect(copias).toHaveLength(5);
    expect(copias.find((c) => c.entidadeId === doFormulario.id)?.dadosAnteriores).toMatchObject({
      dataOcorrencia: "2026-12-01T08:00:00",
    });
  });
});
