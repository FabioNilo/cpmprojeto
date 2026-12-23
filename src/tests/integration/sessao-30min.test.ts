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
  headers: async () => new Headers([["x-caminho", "/disciplina/ocorrencias"]]),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { prisma } from "@/db/prisma";
import { createSessionToken, hashToken } from "@/lib/security/token";
import {
  getCurrentSession,
  requireSession,
  SESSION_COOKIE_NAME,
} from "@/modules/auth/services/session-service";

import { criarColegio, criarPerfil, criarUsuarioComPerfil } from "./helpers/factories";

beforeEach(() => cookieStore.clear());

async function sessaoCriadaHa(minutos: number) {
  const colegio = await criarColegio();
  const perfil = await criarPerfil(`P-SESSAO-${Date.now()}-${minutos}`, []);
  const { usuario } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: perfil.id,
  });
  const token = createSessionToken();
  const sessao = await prisma.sessao.create({
    data: {
      usuarioId: usuario.id,
      colegioAtivoId: colegio.id,
      tokenHash: hashToken(token),
      // O banco ainda diz 8 dias (sessao antiga de antes do deploy).
      expiresAt: new Date(Date.now() + 8 * 24 * 3600_000),
      createdAt: new Date(Date.now() - minutos * 60_000),
    },
  });
  cookieStore.set(SESSION_COOKIE_NAME, token);
  return { token, sessao, usuario, colegio };
}

describe("sessao de 30 minutos no servidor", () => {
  it("aceita sessao com 29 minutos", async () => {
    await sessaoCriadaHa(29);
    expect(await getCurrentSession()).not.toBeNull();
  });

  it("recusa sessao com 31 minutos, revoga e audita uma unica vez", async () => {
    const { sessao } = await sessaoCriadaHa(31);
    expect(await getCurrentSession()).toBeNull();
    expect(await getCurrentSession()).toBeNull();

    const gravada = await prisma.sessao.findUnique({ where: { id: sessao.id } });
    expect(gravada?.revokedAt).not.toBeNull();
    const auditorias = await prisma.auditoria.count({
      where: { acao: "SESSAO_EXPIRADA", entidadeId: sessao.id },
    });
    expect(auditorias).toBe(1);
  });

  it("requireSession manda ao login com aviso e volta para a pagina de origem", async () => {
    await sessaoCriadaHa(40);
    await expect(requireSession()).rejects.toMatchObject({
      digest: expect.stringContaining(
        "/login?motivo=expirada&next=%2Fdisciplina%2Focorrencias",
      ),
    });
  });

  it("token adulterado nao autentica", async () => {
    const { token } = await sessaoCriadaHa(1);
    cookieStore.set(SESSION_COOKIE_NAME, `${token}x`);
    expect(await getCurrentSession()).toBeNull();
  });
});
