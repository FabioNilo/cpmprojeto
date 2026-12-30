import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieStore } = vi.hoisted(() => ({
  cookieStore: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieStore.has(name)
        ? { name, value: cookieStore.get(name) as string }
        : undefined,
    set: (name: string, value: string) => {
      cookieStore.set(name, value);
    },
    delete: (name: string) => {
      cookieStore.delete(name);
    },
    has: (name: string) => cookieStore.has(name),
  }),
  headers: async () =>
    new Headers([
      ["x-forwarded-for", "203.0.113.11"],
      ["user-agent", "vitest-integration"],
    ]),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { prisma } from "@/db/prisma";
import { idleActionState } from "@/lib/actions/action-state";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/session-service";
import {
  determinarAfastamentoAction,
  encerrarAfastamentoAction,
  prorrogarAfastamentoAction,
} from "@/modules/disciplina/actions/d8-actions";
import { encerrarAfastamentosVencidos } from "@/modules/disciplina/services/afastamento-service";
import { PERMISSIONS } from "@/modules/rbac/permissions";

import {
  criarColegio,
  criarPerfil,
  criarSessao,
  criarUsuarioComPerfil,
} from "./helpers/factories";

function form(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
}

beforeEach(() => cookieStore.clear());

// Segunda-feira 02/08/2027 (futuro, para o encerramento automatico nao agir).
const INICIO = "2027-08-02";

async function cenario(natureza: "LEVE" | "ELIMINATORIA" | null = "ELIMINATORIA") {
  const colegio = await criarColegio();
  const perfil = await criarPerfil(`P-AFAST-${Date.now()}-${Math.random()}`, [
    PERMISSIONS.AFASTAMENTOS_MANAGE,
  ]);
  const { usuario } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId: usuario.id, colegioAtivoId: colegio.id }),
  );
  const transgressao = natureza
    ? await prisma.transgressao.create({
        data: {
          codigo: `T-${Date.now()}-${Math.random()}`,
          descricao: "Falta de teste",
          natureza,
        },
      })
    : null;
  const ocorrencia = await prisma.ocorrencia.create({
    data: {
      colegioId: colegio.id,
      comunicanteId: usuario.id,
      dataOcorrencia: new Date(),
      descricao: "Fato de teste para afastamento cautelar.",
      status: "EM_ANALISE",
      motivoSugeridoId: transgressao?.id ?? null,
    },
  });
  const aluno = await prisma.aluno.create({ data: { nome: "Aluno Afast" } });
  const processo = await prisma.ocorrenciaAluno.create({
    data: { ocorrenciaId: ocorrencia.id, alunoId: aluno.id, ordem: 1 },
  });
  return { colegio, usuario, ocorrencia, processo };
}

const determinar = (ocorrenciaAlunoId: string, inicioEm = INICIO) =>
  determinarAfastamentoAction(
    idleActionState,
    form({
      ocorrenciaAlunoId,
      inicioEm,
      justificativa: "Risco grave à ordem escolar, medida urgente.",
    }),
  );
const prorrogar = (afastamentoId: string) =>
  prorrogarAfastamentoAction(idleActionState, form({ afastamentoId }));

async function afastamentoDe(ocorrenciaAlunoId: string) {
  return prisma.afastamentoCautelar.findFirstOrThrow({
    where: { ocorrenciaAlunoId },
  });
}

describe("afastamento cautelar (regras da empresa)", () => {
  it("recusa quando a falta nao e de natureza eliminatoria", async () => {
    const { processo } = await cenario("LEVE");
    const r = await determinar(processo.id);
    expect(r.status).toBe("error");
    expect(r.message).toContain("natureza eliminatória");
    expect(await prisma.afastamentoCautelar.count()).toBe(0);
  });

  it("recusa quando nao ha motivo nem enquadramento", async () => {
    const { processo } = await cenario(null);
    expect((await determinar(processo.id)).status).toBe("error");
  });

  it("aceita com motivo sugerido eliminatorio, sem sindicancia, com 5 dias letivos", async () => {
    const { processo } = await cenario("ELIMINATORIA");
    expect((await determinar(processo.id)).status).toBe("success");
    const a = await afastamentoDe(processo.id);
    expect(a.diasIniciais).toBe(5);
    // 02/08 a 06/08/2027, fim no ultimo instante do dia 06 (Bahia).
    expect(a.fimPrevisto.toISOString()).toBe("2027-08-07T02:59:59.999Z");
    expect(await prisma.sindicancia.count()).toBe(0);
  });

  it("aceita com enquadramento eliminatorio vigente mesmo sem motivo sugerido", async () => {
    const { processo, usuario } = await cenario(null);
    const transgressao = await prisma.transgressao.create({
      data: { codigo: `TE-${Date.now()}`, descricao: "Eliminatoria", natureza: "ELIMINATORIA" },
    });
    await prisma.enquadramentoDisciplinar.create({
      data: {
        ocorrenciaAlunoId: processo.id,
        transgressaoId: transgressao.id,
        natureza: "ELIMINATORIA",
        registradoPorId: usuario.id,
      },
    });
    expect((await determinar(processo.id)).status).toBe("success");
  });

  it("pula dia nao letivo cadastrado pela direcao", async () => {
    const { processo, colegio } = await cenario();
    await prisma.diaNaoLetivo.create({
      data: {
        colegioId: colegio.id,
        data: new Date("2027-08-04T00:00:00.000Z"),
        motivo: "Recesso",
      },
    });
    await determinar(processo.id);
    const a = await afastamentoDe(processo.id);
    // 02, 03, 05, 06, 09 (04 e quarta e foi pulada).
    expect(a.fimPrevisto.toISOString()).toBe("2027-08-10T02:59:59.999Z");
  });

  it("nao permite dois afastamentos em vigor no mesmo processo", async () => {
    const { processo } = await cenario();
    await determinar(processo.id);
    const r = await determinar(processo.id);
    expect(r.status).toBe("error");
    expect(r.message).toContain("em vigor");
    expect(await prisma.afastamentoCautelar.count()).toBe(1);
  });

  it("prorroga uma unica vez, por mais 5 dias letivos", async () => {
    const { processo } = await cenario();
    await determinar(processo.id);
    const a = await afastamentoDe(processo.id);
    expect((await prorrogar(a.id)).status).toBe("success");
    const depois = await afastamentoDe(processo.id);
    expect(depois.status).toBe("PRORROGADO");
    // 09/08 a 13/08/2027.
    expect(depois.fimProrrogado?.toISOString()).toBe("2027-08-14T02:59:59.999Z");
    expect((await prorrogar(a.id)).status).toBe("error");
  });

  it("encerra sozinho ao fim do prazo, com auditoria, e nao prorroga depois", async () => {
    const { processo, colegio } = await cenario();
    await determinar(processo.id);
    const a = await afastamentoDe(processo.id);
    await prisma.afastamentoCautelar.update({
      where: { id: a.id },
      data: { fimPrevisto: new Date(Date.now() - 3600_000) },
    });

    expect(await encerrarAfastamentosVencidos(colegio.id)).toBe(1);
    expect(await encerrarAfastamentosVencidos(colegio.id)).toBe(0);
    const depois = await afastamentoDe(processo.id);
    expect(depois.status).toBe("ENCERRADO");
    expect(depois.encerradoEm).not.toBeNull();
    expect(
      await prisma.auditoria.count({
        where: { acao: "AFASTAMENTO_CAUTELAR_ENCERRADO_AUTOMATICO", entidadeId: a.id },
      }),
    ).toBe(1);
    expect((await prorrogar(a.id)).status).toBe("error");
  });

  it("nao encerra automaticamente o que ainda esta no prazo", async () => {
    const { processo, colegio } = await cenario();
    await determinar(processo.id);
    expect(await encerrarAfastamentosVencidos(colegio.id)).toBe(0);
    expect((await afastamentoDe(processo.id)).status).toBe("ATIVO");
  });

  it("encerramento manual antes do prazo continua possivel", async () => {
    const { processo } = await cenario();
    await determinar(processo.id);
    const a = await afastamentoDe(processo.id);
    const r = await encerrarAfastamentoAction(
      idleActionState,
      form({ afastamentoId: a.id, motivo: "Medida não mais necessária" }),
    );
    expect(r.status).toBe("success");
    expect((await afastamentoDe(processo.id)).status).toBe("ENCERRADO");
  });
});
