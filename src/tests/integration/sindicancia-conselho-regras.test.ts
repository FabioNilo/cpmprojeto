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
      ["x-forwarded-for", "203.0.113.10"],
      ["user-agent", "vitest-integration"],
    ]),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { prisma } from "@/db/prisma";
import { idleActionState } from "@/lib/actions/action-state";
import {
  instaurarConselhoAction,
  instaurarSindicanciaAction,
} from "@/modules/disciplina/actions/d8-actions";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/session-service";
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

async function cenario() {
  const colegio = await criarColegio();
  const perfil = await criarPerfil(`P-D8-${Date.now()}-${Math.random()}`, [
    PERMISSIONS.SINDICANCIAS_MANAGE,
    PERMISSIONS.CONSELHOS_MANAGE,
  ]);
  const { usuario } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId: usuario.id, colegioAtivoId: colegio.id }),
  );
  const ocorrencia = await prisma.ocorrencia.create({
    data: {
      colegioId: colegio.id,
      comunicanteId: usuario.id,
      dataOcorrencia: new Date(),
      descricao: "Fato de teste para sindicancia e conselho.",
      status: "EM_ANALISE",
    },
  });
  const aluno = await prisma.aluno.create({ data: { nome: "Aluno D8" } });
  const processo = await prisma.ocorrenciaAluno.create({
    data: { ocorrenciaId: ocorrencia.id, alunoId: aluno.id, ordem: 1 },
  });
  return { colegio, usuario, ocorrencia, processo };
}

const sindicar = (ocorrenciaId: string) =>
  instaurarSindicanciaAction(
    idleActionState,
    form({ ocorrenciaId, objeto: "Apurar os fatos." }),
  );
const conselhar = (ocorrenciaAlunoId: string) =>
  instaurarConselhoAction(
    idleActionState,
    form({ ocorrenciaAlunoId, objeto: "Apreciar o caso." }),
  );

describe("sindicancia unica e conselho depois da sindicancia (integracao)", () => {
  it("aceita a primeira sindicancia e recusa a segunda no mesmo caso", async () => {
    const { ocorrencia } = await cenario();
    expect((await sindicar(ocorrencia.id)).status).toBe("success");
    const segunda = await sindicar(ocorrencia.id);
    expect(segunda.status).toBe("error");
    expect(segunda.message).toContain("já tem uma sindicância");
    expect(
      await prisma.sindicancia.count({ where: { ocorrenciaId: ocorrencia.id } }),
    ).toBe(1);
  });

  it("recusa a segunda sindicancia mesmo se a primeira foi arquivada", async () => {
    const { ocorrencia } = await cenario();
    await sindicar(ocorrencia.id);
    await prisma.sindicancia.updateMany({
      where: { ocorrenciaId: ocorrencia.id },
      data: { status: "ARQUIVADA" },
    });
    expect((await sindicar(ocorrencia.id)).status).toBe("error");
  });

  it("recusa conselho sem sindicancia", async () => {
    const { processo } = await cenario();
    const r = await conselhar(processo.id);
    expect(r.status).toBe("error");
    expect(r.message).toContain("depois da sindicância");
    expect(await prisma.conselhoDisciplinar.count()).toBe(0);
  });

  it("recusa conselho com sindicancia ainda em andamento", async () => {
    const { ocorrencia, processo } = await cenario();
    await sindicar(ocorrencia.id);
    expect((await conselhar(processo.id)).status).toBe("error");
  });

  it("aceita conselho depois da sindicancia concluida", async () => {
    const { ocorrencia, processo } = await cenario();
    await sindicar(ocorrencia.id);
    await prisma.sindicancia.updateMany({
      where: { ocorrenciaId: ocorrencia.id },
      data: { status: "CONCLUIDA", concluidaEm: new Date() },
    });
    expect((await conselhar(processo.id)).status).toBe("success");
    expect(await prisma.conselhoDisciplinar.count()).toBe(1);
  });
});
