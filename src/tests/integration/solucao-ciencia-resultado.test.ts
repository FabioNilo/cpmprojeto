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
  headers: async () => new Headers([["user-agent", "vitest-integration"]]),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { prisma } from "@/db/prisma";
import { idleActionState } from "@/lib/actions/action-state";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/session-service";
import { confirmarCienciaAction } from "@/modules/disciplina/actions/manifestacao-actions";
import { registrarSolucaoAction } from "@/modules/disciplina/actions/solucao-actions";
import { PERMISSIONS } from "@/modules/rbac/permissions";

import {
  criarColegio,
  criarPerfil,
  criarSessao,
  criarUsuarioComPerfil,
} from "./helpers/factories";

function fd(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

async function entrarComo(usuarioId: string, colegioId: string) {
  cookieStore.clear();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId, colegioAtivoId: colegioId }),
  );
}

async function cenario() {
  const colegio = await criarColegio();
  const perfilGestor = await criarPerfil(`GESTOR-${Date.now()}`, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.OCORRENCIAS_READ_SCHOOL,
    PERMISSIONS.SOLUCOES_REGISTRAR,
    PERMISSIONS.CIENCIAS_CONFIRM,
  ]);
  const perfilResp = await criarPerfil(`RESP-${Date.now()}`, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.CIENCIAS_CONFIRM,
  ]);
  const { usuario: gestor } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfilGestor.id,
    username: `gestor-${Date.now()}`,
  });
  const { usuario: pai } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfilResp.id,
    username: `pai-${Date.now()}`,
  });
  const responsavel = await prisma.responsavel.create({
    data: { usuarioId: pai.id, telefone: "(73) 99999-0000" },
  });
  const aluno = await prisma.aluno.create({ data: { nome: "Aluno Solucao" } });
  await prisma.alunoResponsavel.create({
    data: { alunoId: aluno.id, responsavelId: responsavel.id, principal: true },
  });
  const ocorrencia = await prisma.ocorrencia.create({
    data: {
      colegioId: colegio.id,
      comunicanteId: gestor.id,
      dataOcorrencia: new Date(),
      descricao: "Fato de teste para a solucao.",
      status: "EM_ANALISE",
    },
  });
  const processo = await prisma.ocorrenciaAluno.create({
    data: {
      ocorrenciaId: ocorrencia.id,
      alunoId: aluno.id,
      ordem: 1,
      numeroProcesso: "T-2026-1",
    },
  });
  return { colegio, gestor, pai, responsavel, processo };
}

beforeEach(() => cookieStore.clear());

describe("solucao do Corpo de Alunos e ciencia do resultado", () => {
  it("registra, edita guardando a versao anterior e notifica so na primeira vez", async () => {
    const { colegio, gestor, responsavel, processo } = await cenario();
    await entrarComo(gestor.id, colegio.id);

    const r1 = await registrarSolucaoAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, solucao: "Orientação verbal ao aluno." }),
    );
    expect(r1.status).toBe("success");
    const r2 = await registrarSolucaoAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, solucao: "Orientação verbal e contato com a família." }),
    );
    expect(r2.status).toBe("success");

    const atual = await prisma.ocorrenciaAluno.findUniqueOrThrow({
      where: { id: processo.id },
    });
    expect(atual.solucao).toBe("Orientação verbal e contato com a família.");
    expect(atual.solucaoRegistradaPorId).toBe(gestor.id);

    const auditorias = await prisma.auditoria.findMany({
      where: { acao: "REGISTRO_SOLUCAO", entidadeId: processo.id },
      orderBy: { dataHora: "asc" },
    });
    expect(auditorias).toHaveLength(2);
    expect(auditorias[1].dadosAnteriores).toEqual({ solucao: "Orientação verbal ao aluno." });

    const notificacoes = await prisma.notificacaoResponsavel.count({
      where: { responsavelId: responsavel.id, ocorrenciaAlunoId: processo.id },
    });
    expect(notificacoes).toBe(1);
  });

  it("ciencia do resultado so depois da solucao, uma vez, sem mexer no status", async () => {
    const { colegio, gestor, pai, processo } = await cenario();

    await entrarComo(pai.id, colegio.id);
    const antes = await confirmarCienciaAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, sobre: "DECISAO", meio: "PORTAL" }),
    );
    expect(antes.status).toBe("error");
    expect(antes.message).toContain("ainda não há solução");

    await entrarComo(gestor.id, colegio.id);
    const sol = await registrarSolucaoAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, solucao: "Advertência verbal registrada." }),
    );
    expect(sol, sol.message).toMatchObject({ status: "success" });

    await entrarComo(pai.id, colegio.id);
    const ok = await confirmarCienciaAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, sobre: "DECISAO", meio: "PORTAL" }),
    );
    expect(ok, ok.message).toMatchObject({ status: "success" });
    const repetida = await confirmarCienciaAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, sobre: "DECISAO", meio: "PORTAL" }),
    );
    expect(repetida.status).toBe("error");

    // A ciencia da comunicacao continua disponivel e independente.
    const daComunicacao = await confirmarCienciaAction(
      idleActionState,
      fd({ ocorrenciaAlunoId: processo.id, meio: "PORTAL" }),
    );
    expect(daComunicacao.status).toBe("success");

    const ciencias = await prisma.ciencia.findMany({
      where: { ocorrenciaAlunoId: processo.id },
      select: { sobre: true },
      orderBy: { createdAt: "asc" },
    });
    expect(ciencias.map((c) => c.sobre)).toEqual(["DECISAO", "OCORRENCIA"]);
  });
});
