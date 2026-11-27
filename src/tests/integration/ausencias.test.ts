import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

import { GET as baixarAnexoPortal } from "@/app/(portal)/meus-filhos/anexos/[id]/route";
import { prisma } from "@/db/prisma";
import { idleActionState } from "@/lib/actions/action-state";
import { caminhoNoDisco } from "@/lib/storage/storage-core";
import {
  analisarAusenciaAction,
  informarAusenciaAction,
} from "@/modules/ausencias/actions/ausencia-actions";
import { hojeBahia } from "@/modules/ausencias/services/ausencia-rules";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/session-service";
import { PERMISSIONS } from "@/modules/rbac/permissions";

import {
  criarColegio,
  criarPerfil,
  criarSessao,
  criarUsuarioComPerfil,
} from "./helpers/factories";

const dir = mkdtempSync(path.join(tmpdir(), "cpm-ausencias-"));
beforeAll(() => {
  process.env.STORAGE_DRIVER = "disk";
  process.env.STORAGE_DIR = dir;
});
afterAll(() => {
  delete process.env.STORAGE_DRIVER;
  delete process.env.STORAGE_DIR;
  rmSync(dir, { recursive: true, force: true });
});
beforeEach(() => cookieStore.clear());

const hoje = () => hojeBahia().toISOString().slice(0, 10);

async function entrarComo(usuarioId: string, colegioId: string) {
  cookieStore.clear();
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId, colegioAtivoId: colegioId }),
  );
}

async function cenario() {
  const colegio = await criarColegio();
  const perfilResp = await criarPerfil(`RESP-AUS-${Date.now()}`, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.AUSENCIAS_INFORMAR,
  ]);
  const perfilChefe = await criarPerfil(`CHEFE-AUS-${Date.now()}`, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.AUSENCIAS_READ,
    PERMISSIONS.AUSENCIAS_ANALISAR,
  ]);
  const { usuario: pai } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfilResp.id,
    username: `pai-aus-${Date.now()}`,
  });
  const { usuario: chefe } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfilChefe.id,
    username: `chefe-aus-${Date.now()}`,
  });
  const responsavel = await prisma.responsavel.create({ data: { usuarioId: pai.id } });

  const novoAluno = async (nome: string, doPai: boolean) => {
    const aluno = await prisma.aluno.create({ data: { nome } });
    await prisma.alunoVinculoColegio.create({
      data: { alunoId: aluno.id, colegioId: colegio.id },
    });
    if (doPai) {
      await prisma.alunoResponsavel.create({
        data: { alunoId: aluno.id, responsavelId: responsavel.id },
      });
    }
    return aluno;
  };
  const filho = await novoAluno("Filho Aus", true);
  const outro = await novoAluno("Outro Aus", false);
  return { colegio, pai, chefe, responsavel, filho, outro };
}

function formAviso(campos: Record<string, string>, arquivos: File[] = []) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  for (const a of arquivos) f.append("arquivos", a);
  return f;
}

const pdf = () =>
  new File([new TextEncoder().encode("%PDF-1.4 atestado")], "atestado médico.pdf", {
    type: "application/pdf",
  });

describe("faltas e atrasos informados pelo responsavel", () => {
  it("responsavel informa falta com atestado; arquivo vai para o storage", async () => {
    const { colegio, pai, filho } = await cenario();
    await entrarComo(pai.id, colegio.id);

    await expect(
      informarAusenciaAction(
        idleActionState,
        formAviso(
          { alunoId: filho.id, tipo: "FALTA", dataInicio: hoje(), motivo: "Consulta médica pela manhã." },
          [pdf()],
        ),
      ),
    ).rejects.toThrow(/NEXT_REDIRECT/);

    const aviso = await prisma.avisoAusencia.findFirstOrThrow({
      where: { alunoId: filho.id },
      include: { anexos: true },
    });
    expect(aviso).toMatchObject({ tipo: "FALTA", status: "PENDENTE", dataFim: null, horaChegada: null });
    expect(aviso.anexos).toHaveLength(1);
    expect(aviso.anexos[0]).toMatchObject({ categoria: "AUSENCIA", nomeArquivo: "atestado medico.pdf" });
    expect(existsSync(caminhoNoDisco(aviso.anexos[0].storagePath))).toBe(true);

    // O proprio responsavel baixa o arquivo pelo portal.
    const resp = await baixarAnexoPortal(new Request("http://x/meus-filhos/anexos/a"), {
      params: Promise.resolve({ id: aviso.anexos[0].id }),
    });
    expect(resp.status).toBe(307);
    expect(resp.headers.get("location")).toContain("/api/arquivos-locais?");
  });

  it("recusa aluno que nao e filho, arquivo de tipo errado e atraso sem hora", async () => {
    const { colegio, pai, filho, outro } = await cenario();
    await entrarComo(pai.id, colegio.id);

    const alheio = await informarAusenciaAction(
      idleActionState,
      formAviso({ alunoId: outro.id, tipo: "FALTA", dataInicio: hoje(), motivo: "Motivo qualquer longo." }),
    );
    expect(alheio.status).toBe("error");

    const exe = await informarAusenciaAction(
      idleActionState,
      formAviso(
        { alunoId: filho.id, tipo: "FALTA", dataInicio: hoje(), motivo: "Motivo qualquer longo." },
        [new File(["x"], "virus.exe", { type: "application/x-msdownload" })],
      ),
    );
    expect(exe.status).toBe("error");

    const semHora = await informarAusenciaAction(
      idleActionState,
      formAviso({ alunoId: filho.id, tipo: "ATRASO", dataInicio: hoje(), motivo: "Ônibus quebrou no caminho." }),
    );
    expect(semHora).toMatchObject({ status: "error" });
    expect(semHora.message).toMatch(/horário/);

    expect(await prisma.avisoAusencia.count()).toBe(0);
  });

  it("escola analisa: nao aceitar exige parecer, notifica e nao reanalisa", async () => {
    const { colegio, pai, chefe, responsavel, filho } = await cenario();
    await entrarComo(pai.id, colegio.id);
    await informarAusenciaAction(
      idleActionState,
      formAviso({ alunoId: filho.id, tipo: "ATRASO", dataInicio: hoje(), horaChegada: "07:45", motivo: "Ônibus quebrou no caminho." }),
    ).catch(() => undefined);
    const aviso = await prisma.avisoAusencia.findFirstOrThrow({ where: { alunoId: filho.id } });
    expect(aviso.horaChegada).toBe("07:45");

    await entrarComo(chefe.id, colegio.id);
    const f = (campos: Record<string, string>) => {
      const x = new FormData();
      for (const [k, v] of Object.entries(campos)) x.set(k, v);
      return x;
    };
    const semParecer = await analisarAusenciaAction(
      idleActionState,
      f({ avisoId: aviso.id, resultado: "NAO_ACEITA", parecer: "" }),
    );
    expect(semParecer.status).toBe("error");

    const ok = await analisarAusenciaAction(
      idleActionState,
      f({ avisoId: aviso.id, resultado: "NAO_ACEITA", parecer: "Sem comprovante do transporte." }),
    );
    expect(ok.status).toBe("success");
    const analisado = await prisma.avisoAusencia.findUniqueOrThrow({ where: { id: aviso.id } });
    expect(analisado).toMatchObject({ status: "NAO_ACEITA", analisadoPorId: chefe.id });

    const notif = await prisma.notificacaoResponsavel.findFirstOrThrow({
      where: { responsavelId: responsavel.id, tipo: "RESPOSTA_AUSENCIA" },
    });
    expect(notif.mensagem).toContain("Sem comprovante do transporte.");

    const denovo = await analisarAusenciaAction(
      idleActionState,
      f({ avisoId: aviso.id, resultado: "ACEITA", parecer: "" }),
    );
    expect(denovo.status).toBe("error");
  });
});
