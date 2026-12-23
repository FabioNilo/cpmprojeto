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
      ["x-forwarded-for", "203.0.113.9"],
      ["user-agent", "vitest-integration"],
    ]),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

import { prisma } from "@/db/prisma";
import { idleActionState } from "@/lib/actions/action-state";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/session-service";
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { alterarPerfilUsuarioAction } from "@/modules/usuarios/actions/usuario-actions";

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

async function entrar(usuarioId: string, colegioId: string) {
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId, colegioAtivoId: colegioId }),
  );
}

async function alterar(id: string, perfilId: number) {
  return alterarPerfilUsuarioAction(
    idleActionState,
    form({ id, perfilId: String(perfilId) }),
  );
}

async function codigosDe(usuarioId: string, colegioId: string) {
  const v = await prisma.usuarioColegio.findFirstOrThrow({
    where: { usuarioId, colegioId },
    select: { perfis: { select: { perfil: { select: { codigo: true } } } } },
  });
  return v.perfis.map((p) => p.perfil.codigo).sort();
}

let n = 0;
const un = (p: string) => `${p}-${Date.now()}-${++n}`;

async function cenario() {
  const colegio = await criarColegio();
  const gestor = await criarPerfil(un("GESTOR_ALT"), [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.USUARIOS_MANAGE,
  ]);
  const militar = await criarPerfil(un("MILITAR_ALT"), []);
  const comandante = await criarPerfil(un("COMANDANTE_ALT"), []);
  const { usuario: autor } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: gestor.id,
  });
  const { usuario: alvo } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: militar.id,
  });
  await entrar(autor.id, colegio.id);
  return { colegio, gestor, militar, comandante, autor, alvo };
}

beforeEach(() => cookieStore.clear());

describe("alterar perfil do usuario no colegio ativo", () => {
  it("troca o perfil, remove o anterior e audita antes e depois", async () => {
    const c = await cenario();

    const r = await alterar(c.alvo.id, c.comandante.id);

    expect(r.status).toBe("success");
    expect(await codigosDe(c.alvo.id, c.colegio.id)).toEqual([
      c.comandante.codigo,
    ]);
    const aud = await prisma.auditoria.findFirstOrThrow({
      where: { acao: "ALTERACAO_PERFIL_USUARIO", entidadeId: c.alvo.id },
    });
    expect(aud.usuarioId).toBe(c.autor.id);
    expect(JSON.stringify(aud.dadosAnteriores)).toContain(c.militar.codigo);
    expect(JSON.stringify(aud.dadosNovos)).toContain(c.comandante.codigo);
  });

  it("mesmo perfil nao muda nada nem gera auditoria", async () => {
    const c = await cenario();

    const r = await alterar(c.alvo.id, c.militar.id);

    expect(r.status).toBe("success");
    expect(
      await prisma.auditoria.count({
        where: { acao: "ALTERACAO_PERFIL_USUARIO", entidadeId: c.alvo.id },
      }),
    ).toBe(0);
  });

  it("nao deixa alterar o proprio perfil", async () => {
    const c = await cenario();

    const r = await alterar(c.autor.id, c.comandante.id);

    expect(r.status).toBe("error");
    expect(await codigosDe(c.autor.id, c.colegio.id)).toEqual([c.gestor.codigo]);
  });

  it("nao altera usuario de outro colegio", async () => {
    const c = await cenario();
    const outro = await criarColegio();
    const { usuario: forasteiro } = await criarUsuarioComPerfil({
      colegioId: outro.id,
      perfilId: c.militar.id,
    });

    const r = await alterar(forasteiro.id, c.comandante.id);

    expect(r.status).toBe("error");
    expect(await codigosDe(forasteiro.id, outro.id)).toEqual([c.militar.codigo]);
  });

  it("sem a permissao de gerenciar usuarios a acao e negada", async () => {
    const c = await cenario();
    const { usuario: comum } = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: c.militar.id,
    });
    await entrar(comum.id, c.colegio.id);

    await expect(alterar(c.alvo.id, c.comandante.id)).rejects.toThrow();
    expect(await codigosDe(c.alvo.id, c.colegio.id)).toEqual([c.militar.codigo]);
  });

  it("nao promove ninguem a chefe de setor por aqui", async () => {
    const c = await cenario();
    const chefe = await criarPerfil(ROLE_CODES.CHEFE_DE_SETOR, [
      PERMISSIONS.DASHBOARD_ACCESS,
    ]);

    const r = await alterar(c.alvo.id, chefe.id);

    expect(r.status).toBe("error");
    expect(await codigosDe(c.alvo.id, c.colegio.id)).toEqual([c.militar.codigo]);
  });

  it("quem deixa de ser chefe de setor perde as permissoes individuais", async () => {
    const c = await cenario();
    const chefe = await criarPerfil(ROLE_CODES.CHEFE_DE_SETOR, [
      PERMISSIONS.DASHBOARD_ACCESS,
    ]);
    const { usuario: umChefe, vinculo } = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: chefe.id,
    });
    const perm = await prisma.permissao.findFirstOrThrow({
      where: { codigo: PERMISSIONS.DASHBOARD_ACCESS },
    });
    await prisma.usuarioColegioPermissao.create({
      data: { usuarioColegioId: vinculo.id, permissaoId: perm.id },
    });

    const r = await alterar(umChefe.id, c.militar.id);

    expect(r.status).toBe("success");
    expect(
      await prisma.usuarioColegioPermissao.count({
        where: { usuarioColegioId: vinculo.id },
      }),
    ).toBe(0);
  });

  it("diretor nao altera administrador, mas administrador pode", async () => {
    const c = await cenario();
    const admin = await criarPerfil(ROLE_CODES.ADMINISTRADOR, [
      PERMISSIONS.USUARIOS_MANAGE,
    ]);
    const { usuario: umAdmin } = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: admin.id,
    });

    const negado = await alterar(umAdmin.id, c.militar.id);
    expect(negado.status).toBe("error");
    expect(await codigosDe(umAdmin.id, c.colegio.id)).toEqual([
      ROLE_CODES.ADMINISTRADOR,
    ]);

    const { usuario: outroAdmin } = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: admin.id,
    });
    await entrar(outroAdmin.id, c.colegio.id);
    const ok = await alterar(umAdmin.id, c.militar.id);
    expect(ok.status).toBe("success");
  });

  it("PM-pai mantem o perfil RESPONSAVEL ao trocar o perfil de servico", async () => {
    const c = await cenario();
    const resp = await criarPerfil(ROLE_CODES.RESPONSAVEL, []);
    await prisma.usuarioColegioPerfil.create({
      data: {
        usuarioColegioId: (
          await prisma.usuarioColegio.findFirstOrThrow({
            where: { usuarioId: c.alvo.id, colegioId: c.colegio.id },
          })
        ).id,
        perfilId: resp.id,
      },
    });
    await prisma.responsavel.create({
      data: { usuarioId: c.alvo.id },
    });

    const r = await alterar(c.alvo.id, c.comandante.id);

    expect(r.status).toBe("success");
    expect(await codigosDe(c.alvo.id, c.colegio.id)).toEqual(
      [c.comandante.codigo, ROLE_CODES.RESPONSAVEL].sort(),
    );
  });
});
