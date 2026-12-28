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

// criadaHa: minutos desde o login; semUsoHa: minutos desde o ultimo uso (o
// prazo no banco e ultimo uso + 30 min).
async function sessaoCriadaHa(criadaHa: number, semUsoHa = criadaHa) {
  const colegio = await criarColegio();
  const perfil = await criarPerfil(`P-SESSAO-${Date.now()}-${criadaHa}-${semUsoHa}`, []);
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
      expiresAt: new Date(Date.now() - semUsoHa * 60_000 + 30 * 60_000),
      createdAt: new Date(Date.now() - criadaHa * 60_000),
    },
  });
  cookieStore.set(SESSION_COOKIE_NAME, token);
  return { token, sessao, usuario, colegio };
}

describe("sessao de 30 minutos sem atividade no servidor", () => {
  it("aceita sessao com 29 minutos sem uso", async () => {
    await sessaoCriadaHa(29);
    expect(await getCurrentSession()).not.toBeNull();
  });

  it("recusa sessao com 31 minutos sem uso, revoga e audita uma unica vez", async () => {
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

  it("quem usa continua dentro: login ha 3 h, ultimo uso ha 10 min", async () => {
    await sessaoCriadaHa(180, 10);
    expect(await getCurrentSession()).not.toBeNull();
  });

  it("o uso renova o prazo no banco", async () => {
    const { sessao } = await sessaoCriadaHa(20, 20);
    expect(await getCurrentSession()).not.toBeNull();
    const gravada = await prisma.sessao.findUnique({ where: { id: sessao.id } });
    const restante = (gravada!.expiresAt.getTime() - Date.now()) / 60_000;
    expect(restante).toBeGreaterThan(29);
    expect(restante).toBeLessThanOrEqual(30);
  });

  it("consulta sem renovar (relogio do navegador) nao estende o prazo", async () => {
    const { sessao } = await sessaoCriadaHa(20, 20);
    const antes = (await prisma.sessao.findUnique({ where: { id: sessao.id } }))!.expiresAt;
    expect(await getCurrentSession({ renovar: false })).not.toBeNull();
    const depois = (await prisma.sessao.findUnique({ where: { id: sessao.id } }))!.expiresAt;
    expect(depois.getTime()).toBe(antes.getTime());
  });

  it("teto de 12 h: mesmo usando, a sessao cai", async () => {
    await sessaoCriadaHa(13 * 60, 1);
    expect(await getCurrentSession()).toBeNull();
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
