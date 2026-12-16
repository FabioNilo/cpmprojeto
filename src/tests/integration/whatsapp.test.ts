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
import {
  registrarEnvioWhatsappAction,
  salvarModeloWhatsappAction,
} from "@/modules/notificacoes/actions/whatsapp-actions";
import { PERMISSIONS } from "@/modules/rbac/permissions";

import {
  criarColegio,
  criarPerfil,
  criarSessao,
  criarUsuarioComPerfil,
} from "./helpers/factories";

async function cenario(opcoes: { numero?: string | null; telefone?: string } = {}) {
  const colegio = await criarColegio();
  const perfil = await criarPerfil(`GESTOR-WA-${Date.now()}`, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.WHATSAPP_ENVIAR,
    PERMISSIONS.DISCIPLINA_CATALOGOS_MANAGE,
  ]);
  const { usuario: gestor } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
    username: `gestor-wa-${Date.now()}`,
  });
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId: gestor.id, colegioAtivoId: colegio.id }),
  );

  const novoResponsavel = async (telefone: string) => {
    const u = await prisma.usuario.create({
      data: {
        nome: `Resp ${telefone}`,
        username: `resp-${Date.now()}-${Math.random()}`,
        passwordHash: "x",
      },
    });
    return prisma.responsavel.create({ data: { usuarioId: u.id, telefone } });
  };
  const responsavel = await novoResponsavel(opcoes.telefone ?? "(73) 99876-5432");
  const outro = await novoResponsavel("(73) 98888-7777");

  const aluno = await prisma.aluno.create({ data: { nome: "Aluno WA" } });
  await prisma.alunoResponsavel.create({
    data: { alunoId: aluno.id, responsavelId: responsavel.id, principal: true },
  });
  const ocorrencia = await prisma.ocorrencia.create({
    data: {
      colegioId: colegio.id,
      comunicanteId: gestor.id,
      dataOcorrencia: new Date(),
      descricao: "Fato de teste do WhatsApp.",
      status: "ENVIADA",
    },
  });
  const processo = await prisma.ocorrenciaAluno.create({
    data: {
      ocorrenciaId: ocorrencia.id,
      alunoId: aluno.id,
      ordem: 1,
      numeroProcesso: opcoes.numero === undefined ? `WA-2026-${aluno.id}` : opcoes.numero,
    },
  });
  return { colegio, gestor, responsavel, outro, processo };
}

beforeEach(() => cookieStore.clear());

describe("envio do resumo por WhatsApp", () => {
  it("registra o envio com texto final e devolve o link wa.me", async () => {
    const { gestor, responsavel, processo } = await cenario();
    const r = await registrarEnvioWhatsappAction({
      ocorrenciaAlunoId: processo.id,
      responsavelId: responsavel.id,
      mensagem: "Olá, texto ajustado & final",
    });
    expect(r).toEqual({
      ok: true,
      url: "https://wa.me/5573998765432?text=Ol%C3%A1%2C%20texto%20ajustado%20%26%20final",
    });
    const envios = await prisma.envioWhatsapp.findMany({
      where: { ocorrenciaAlunoId: processo.id },
    });
    expect(envios).toHaveLength(1);
    expect(envios[0]).toMatchObject({
      telefone: "5573998765432",
      mensagem: "Olá, texto ajustado & final",
      enviadoPorId: gestor.id,
      responsavelId: responsavel.id,
    });
    expect(
      await prisma.auditoria.count({ where: { acao: "ENVIO_WHATSAPP" } }),
    ).toBe(1);
  });

  it("recusa responsavel de outro aluno, processo sem numero e telefone invalido", async () => {
    const a = await cenario();
    const alheio = await registrarEnvioWhatsappAction({
      ocorrenciaAlunoId: a.processo.id,
      responsavelId: a.outro.id,
      mensagem: "x",
    });
    expect(alheio.ok).toBe(false);

    cookieStore.clear();
    const b = await cenario({ numero: null });
    const semNumero = await registrarEnvioWhatsappAction({
      ocorrenciaAlunoId: b.processo.id,
      responsavelId: b.responsavel.id,
      mensagem: "x",
    });
    expect(semNumero).toMatchObject({ ok: false });

    cookieStore.clear();
    const c = await cenario({ telefone: "1234" });
    const telefoneRuim = await registrarEnvioWhatsappAction({
      ocorrenciaAlunoId: c.processo.id,
      responsavelId: c.responsavel.id,
      mensagem: "x",
    });
    expect(telefoneRuim).toMatchObject({ ok: false });

    expect(await prisma.envioWhatsapp.count()).toBe(0);
  });

  it("salva o modelo do colegio e restaura o padrao", async () => {
    const { colegio } = await cenario();
    const fd = new FormData();
    fd.set("modelo", "Oi {responsavel}: {resumo}");
    expect((await salvarModeloWhatsappAction(idleActionState, fd)).status).toBe("success");
    expect(
      (await prisma.colegio.findUniqueOrThrow({ where: { id: colegio.id } })).modeloWhatsapp,
    ).toBe("Oi {responsavel}: {resumo}");

    const restaurar = new FormData();
    restaurar.set("modelo", "qualquer");
    restaurar.set("restaurar", "1");
    await salvarModeloWhatsappAction(idleActionState, restaurar);
    expect(
      (await prisma.colegio.findUniqueOrThrow({ where: { id: colegio.id } })).modeloWhatsapp,
    ).toBeNull();
  });
});
