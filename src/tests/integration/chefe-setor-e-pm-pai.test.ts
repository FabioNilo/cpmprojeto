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
import { hashPassword } from "@/lib/security/password";
import { idleActionState } from "@/lib/actions/action-state";
import { aplicarEscolhaDeModo } from "@/modules/auth/services/escolha-modo-service";
import { SESSION_COOKIE_NAME } from "@/modules/auth/services/session-service";
import {
  atualizarPermissoesChefeSetorAction,
  createChefeSetorAction,
} from "@/modules/chefe-setor/actions/chefe-setor-actions";
import { createOcorrenciaAction } from "@/modules/disciplina/actions/ocorrencia-actions";
import { registrarSolucaoAction } from "@/modules/disciplina/actions/solucao-actions";
import { analisarAusenciaAction } from "@/modules/ausencias/actions/ausencia-actions";
import { gerarFichaAction } from "@/modules/disciplina/actions/ficha-actions";
import { listAvisosEscola } from "@/modules/ausencias/queries/ausencias";
import { listReconsideracoes } from "@/modules/disciplina/queries/list-reconsideracoes";
import {
  escopoOcorrencia,
  filtroAnexoLegivel,
} from "@/modules/disciplina/services/escopo-acesso";
import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";
import { requirePermission } from "@/modules/rbac/services/rbac-service";
import { vincularMilitarComoResponsavelAction } from "@/modules/responsaveis/actions/pm-pai-actions";
import { getTenantContext } from "@/modules/tenancy/services/tenant-context";
import { updateUsuarioAction } from "@/modules/usuarios/actions/usuario-actions";

import {
  criarColegio,
  criarPerfil,
  criarSessao,
  criarUsuarioComPerfil,
} from "./helpers/factories";

function form(campos: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) {
    for (const item of Array.isArray(v) ? v : [v]) f.append(k, item);
  }
  return f;
}

async function entrar(usuarioId: string, colegioId: string) {
  cookieStore.set(
    SESSION_COOKIE_NAME,
    await criarSessao({ usuarioId, colegioAtivoId: colegioId }),
  );
}

let sufixo = 0;
const unico = (p: string) => `${p}-${Date.now()}-${++sufixo}`;

async function perfilChefe() {
  return criarPerfil(ROLE_CODES.CHEFE_DE_SETOR, [PERMISSIONS.DASHBOARD_ACCESS]);
}

async function criarChefe(colegioId: string, setor = "Secretaria") {
  const perfil = await prisma.perfil.findUniqueOrThrow({
    where: { codigo: ROLE_CODES.CHEFE_DE_SETOR },
  });
  const { usuario, vinculo } = await criarUsuarioComPerfil({
    colegioId,
    perfilId: perfil.id,
  });
  await prisma.usuarioColegio.update({
    where: { id: vinculo.id },
    data: { setor },
  });
  return { usuario, vinculo };
}

async function conceder(vinculoId: string, codigos: string[]) {
  const permissoes = await prisma.permissao.findMany({
    where: { codigo: { in: codigos } },
  });
  await prisma.usuarioColegioPermissao.createMany({
    data: permissoes.map((p) => ({
      usuarioColegioId: vinculoId,
      permissaoId: p.id,
    })),
  });
}

beforeEach(() => cookieStore.clear());

describe("chefe de setor - menor privilegio", () => {
  it("sem nenhuma permissao marcada, so ve o inicio", async () => {
    const colegio = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_ALVO", Object.values(PERMISSIONS)); // catalogo completo
    const { usuario } = await criarChefe(colegio.id);
    await entrar(usuario.id, colegio.id);

    const context = await getTenantContext();
    expect(context.permissoes).toEqual([PERMISSIONS.DASHBOARD_ACCESS]);
    expect(context.setor).toBe("Secretaria");
    await expect(requirePermission(PERMISSIONS.ALUNOS_READ)).rejects.toThrow();
    expect(
      await prisma.auditoria.count({ where: { acao: "ACESSO_NEGADO" } }),
    ).toBe(1);
  });

  it("recebe exatamente as permissoes cadastradas para ele", async () => {
    const colegio = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario, vinculo } = await criarChefe(colegio.id);
    await conceder(vinculo.id, [PERMISSIONS.ALUNOS_READ]);
    await entrar(usuario.id, colegio.id);

    const context = await getTenantContext();
    expect(context.permissoes.sort()).toEqual(
      [PERMISSIONS.ALUNOS_READ, PERMISSIONS.DASHBOARD_ACCESS].sort(),
    );
    await expect(requirePermission(PERMISSIONS.ALUNOS_READ)).resolves.toBeTruthy();
    await expect(requirePermission(PERMISSIONS.SANCOES_APPLY)).rejects.toThrow();
  });

  it("escopo por colegio: concessao de um colegio nao vale em outro", async () => {
    const a = await criarColegio();
    const b = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario, vinculo } = await criarChefe(a.id);
    await conceder(vinculo.id, [PERMISSIONS.ALUNOS_READ]);
    const perfil = await prisma.perfil.findUniqueOrThrow({
      where: { codigo: ROLE_CODES.CHEFE_DE_SETOR },
    });
    const vinculoB = await prisma.usuarioColegio.create({
      data: { usuarioId: usuario.id, colegioId: b.id },
    });
    await prisma.usuarioColegioPerfil.create({
      data: { usuarioColegioId: vinculoB.id, perfilId: perfil.id },
    });

    await entrar(usuario.id, b.id);
    const context = await getTenantContext();
    expect(context.permissoes).toEqual([PERMISSIONS.DASHBOARD_ACCESS]);
  });

  it("concessao orfa (usuario que deixou de ser chefe) nao vale", async () => {
    const colegio = await criarColegio();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const militar = await criarPerfil(ROLE_CODES.MILITAR, [
      PERMISSIONS.DASHBOARD_ACCESS,
    ]);
    const { usuario, vinculo } = await criarUsuarioComPerfil({
      colegioId: colegio.id,
      perfilId: militar.id,
    });
    await conceder(vinculo.id, [PERMISSIONS.SANCOES_APPLY]);
    await entrar(usuario.id, colegio.id);

    const context = await getTenantContext();
    expect(context.permissoes).not.toContain(PERMISSIONS.SANCOES_APPLY);
  });
});

describe("chefe de setor - anti-escalada e auditoria", () => {
  async function gestor(colegioId: string, permissoes: string[]) {
    const perfil = await criarPerfil(unico("GESTOR"), [
      PERMISSIONS.DASHBOARD_ACCESS,
      PERMISSIONS.USUARIOS_MANAGE,
      ...permissoes,
    ]);
    const { usuario, vinculo } = await criarUsuarioComPerfil({
      colegioId,
      perfilId: perfil.id,
    });
    return { usuario, vinculo };
  }

  const dadosBase = () => ({
    nome: "Chefe Novo",
    posto: "",
    setor: "Almoxarifado",
    username: unico("chefe"),
    email: "",
    cpf: "",
    password: "Senha@12345",
  });

  it("criador so concede o que ele mesmo tem; tudo auditado", async () => {
    const colegio = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario: autor } = await gestor(colegio.id, [
      PERMISSIONS.ALUNOS_READ,
    ]);
    await entrar(autor.id, colegio.id);

    // acima da alcada
    const negado = await createChefeSetorAction(
      idleActionState,
      form({ ...dadosBase(), permissoes: [PERMISSIONS.SANCOES_APPLY] }),
    );
    expect(negado.status).toBe("error");
    expect(await prisma.usuarioColegioPermissao.count()).toBe(0);
    expect(
      await prisma.auditoria.count({ where: { acao: "CONCESSAO_PERMISSAO_NEGADA" } }),
    ).toBe(1);

    // nao delegavel, mesmo o autor possuindo
    const naoDelegavel = await createChefeSetorAction(
      idleActionState,
      form({ ...dadosBase(), permissoes: [PERMISSIONS.USUARIOS_MANAGE] }),
    );
    expect(naoDelegavel.status).toBe("error");

    // dentro da alcada
    const dados = dadosBase();
    const ok = await createChefeSetorAction(
      idleActionState,
      form({ ...dados, permissoes: [PERMISSIONS.ALUNOS_READ] }),
    );
    expect(ok.status).toBe("success");
    const criado = await prisma.usuario.findUniqueOrThrow({
      where: { username: dados.username },
      include: { colegios: { include: { permissoes: true, perfis: true } } },
    });
    expect(criado.colegios[0].setor).toBe("Almoxarifado");
    expect(criado.colegios[0].permissoes).toHaveLength(1);
    expect(criado.colegios[0].permissoes[0].concedidaPorId).toBe(autor.id);
    expect(
      await prisma.auditoria.count({ where: { acao: "CRIACAO_CHEFE_SETOR" } }),
    ).toBe(1);
  });

  it("chefe de setor nunca altera as proprias permissoes", async () => {
    const colegio = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario, vinculo } = await criarChefe(colegio.id);
    // Cenario extremo: dados corrompidos dao USUARIOS_MANAGE direto no banco.
    const perfilGestor = await criarPerfil(unico("GESTOR"), [
      PERMISSIONS.USUARIOS_MANAGE,
      PERMISSIONS.SANCOES_APPLY,
    ]);
    await prisma.usuarioColegioPerfil.create({
      data: { usuarioColegioId: vinculo.id, perfilId: perfilGestor.id },
    });
    await entrar(usuario.id, colegio.id);

    const r = await atualizarPermissoesChefeSetorAction(
      idleActionState,
      form({
        usuarioId: usuario.id,
        setor: "Secretaria",
        permissoes: [PERMISSIONS.SANCOES_APPLY],
      }),
    );
    expect(r.status).toBe("error");
    expect(await prisma.usuarioColegioPermissao.count()).toBe(0);
  });

  it("na edicao: nao adiciona acima da alcada, mas pode manter e revogar", async () => {
    const colegio = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario: autor } = await gestor(colegio.id, [
      PERMISSIONS.ALUNOS_READ,
    ]);
    const { usuario: alvo, vinculo } = await criarChefe(colegio.id);
    await conceder(vinculo.id, [
      PERMISSIONS.SANCOES_APPLY, // o autor NAO tem
      PERMISSIONS.ALUNOS_READ,
    ]);
    await entrar(autor.id, colegio.id);

    // tentar adicionar TURMAS_READ (autor nao tem): negado, nada muda
    const negado = await atualizarPermissoesChefeSetorAction(
      idleActionState,
      form({
        usuarioId: alvo.id,
        setor: "Secretaria",
        permissoes: [
          PERMISSIONS.SANCOES_APPLY,
          PERMISSIONS.ALUNOS_READ,
          PERMISSIONS.TURMAS_READ,
        ],
      }),
    );
    expect(negado.status).toBe("error");
    expect(await prisma.usuarioColegioPermissao.count()).toBe(2);

    // manter SANCOES_APPLY e revogar ALUNOS_READ: permitido
    const ok = await atualizarPermissoesChefeSetorAction(
      idleActionState,
      form({
        usuarioId: alvo.id,
        setor: "Saude",
        permissoes: [PERMISSIONS.SANCOES_APPLY],
      }),
    );
    expect(ok.status).toBe("success");
    const restantes = await prisma.usuarioColegioPermissao.findMany({
      include: { permissao: true },
    });
    expect(restantes.map((p) => p.permissao.codigo)).toEqual([
      PERMISSIONS.SANCOES_APPLY,
    ]);
    const log = await prisma.auditoria.findFirstOrThrow({
      where: { acao: "ALTERACAO_PERMISSOES_CHEFE_SETOR" },
    });
    expect(log.dadosNovos).toMatchObject({
      setor: "Saude",
      removidas: [PERMISSIONS.ALUNOS_READ],
    });
  });

  it("chefe de outro colegio nao pode ser alterado", async () => {
    const a = await criarColegio();
    const b = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario: autor } = await gestor(a.id, [PERMISSIONS.ALUNOS_READ]);
    const { usuario: alvoB } = await criarChefe(b.id);
    await entrar(autor.id, a.id);

    const r = await atualizarPermissoesChefeSetorAction(
      idleActionState,
      form({
        usuarioId: alvoB.id,
        setor: "X",
        permissoes: [PERMISSIONS.ALUNOS_READ],
      }),
    );
    expect(r.status).toBe("error");
    expect(await prisma.usuarioColegioPermissao.count()).toBe(0);
  });

  it("sem USUARIOS_MANAGE (ex.: o proprio chefe) as acoes sao negadas", async () => {
    const colegio = await criarColegio();
    await perfilChefe();
    await criarPerfil("X_CATALOGO", Object.values(PERMISSIONS));
    const { usuario } = await criarChefe(colegio.id);
    await entrar(usuario.id, colegio.id);
    await expect(
      createChefeSetorAction(idleActionState, form({ ...dadosBase(), permissoes: [] })),
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------- PM-pai

async function cenarioPmPai() {
  const colegio = await criarColegio();
  const senha = "Senha@12345";
  const militar = await criarPerfil(ROLE_CODES.MILITAR, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.OCORRENCIAS_CREATE,
    PERMISSIONS.OCORRENCIAS_READ_OWN,
    PERMISSIONS.OCORRENCIAS_READ_SCHOOL,
    PERMISSIONS.SOLUCOES_REGISTRAR,
  ]);
  const responsavelPerfil = await criarPerfil(ROLE_CODES.RESPONSAVEL, [
    PERMISSIONS.DASHBOARD_ACCESS,
    PERMISSIONS.AUSENCIAS_INFORMAR,
    PERMISSIONS.MANIFESTACOES_CREATE,
  ]);
  const { usuario, vinculo } = await criarUsuarioComPerfil({
    colegioId: colegio.id,
    perfilId: militar.id,
    username: unico("pm"),
    senha,
  });
  await prisma.usuarioColegioPerfil.create({
    data: { usuarioColegioId: vinculo.id, perfilId: responsavelPerfil.id },
  });
  const responsavel = await prisma.responsavel.create({
    data: { usuarioId: usuario.id },
  });

  const filho = await prisma.aluno.create({ data: { nome: "Filho do PM" } });
  const outro = await prisma.aluno.create({ data: { nome: "Outro aluno" } });
  for (const a of [filho, outro]) {
    await prisma.alunoVinculoColegio.create({
      data: { alunoId: a.id, colegioId: colegio.id },
    });
  }
  await prisma.alunoResponsavel.create({
    data: { alunoId: filho.id, responsavelId: responsavel.id },
  });

  const token = await criarSessao({
    usuarioId: usuario.id,
    colegioAtivoId: colegio.id,
  });
  cookieStore.set(SESSION_COOKIE_NAME, token);
  const sessao = await prisma.sessao.findFirstOrThrow({
    where: { usuarioId: usuario.id },
  });

  return { colegio, usuario, vinculo, filho, outro, sessao, senha, responsavel };
}

async function escolher(
  c: Awaited<ReturnType<typeof cenarioPmPai>>,
  modo: string,
  senha?: string,
) {
  return aplicarEscolhaDeModo({
    sessaoId: c.sessao.id,
    usuarioId: c.usuario.id,
    colegioId: c.colegio.id,
    modoSolicitado: modo,
    senha,
  });
}

const dadosOcorrencia = (alunoIds: string[]) =>
  form({
    tipo: "DISCIPLINAR",
    dataOcorrencia: "2026-12-10T10:00",
    local: "",
    materia: "",
    motivoSugeridoId: "",
    descricao: "Descricao com mais de dez caracteres.",
    alunoIds,
  });

describe("PM-pai - dois modos na mesma conta", () => {
  it("contas de um modo so (as 14 do Corpo de Alunos) seguem como antes", async () => {
    const colegio = await criarColegio();
    const militar = await criarPerfil(ROLE_CODES.MILITAR, [
      PERMISSIONS.DASHBOARD_ACCESS,
      PERMISSIONS.OCORRENCIAS_CREATE,
    ]);
    const { usuario } = await criarUsuarioComPerfil({
      colegioId: colegio.id,
      perfilId: militar.id,
    });
    await entrar(usuario.id, colegio.id);

    const context = await getTenantContext();
    expect(context.modo).toBe("SERVICO");
    expect(context.ehResponsavel).toBe(false);
    expect(context.perfis).toEqual([ROLE_CODES.MILITAR]);
    expect(context.permissoes.sort()).toEqual(
      [PERMISSIONS.DASHBOARD_ACCESS, PERMISSIONS.OCORRENCIAS_CREATE].sort(),
    );
    expect(context.alunosImpedidos).toEqual([]);
  });

  it("sem escolher o modo, nada do sistema abre (manda para /escolher-modo)", async () => {
    await cenarioPmPai();
    await expect(getTenantContext()).rejects.toMatchObject({
      digest: expect.stringContaining("/escolher-modo"),
    });
  });

  it("modo servico: so perfis de servico, nada de responsavel, filho impedido", async () => {
    const c = await cenarioPmPai();
    expect(await escolher(c, "SERVICO")).toEqual({ ok: true, modo: "SERVICO" });

    const context = await getTenantContext();
    expect(context.modo).toBe("SERVICO");
    expect(context.ehResponsavel).toBe(false);
    expect(context.perfis).toEqual([ROLE_CODES.MILITAR]);
    expect(context.permissoes).not.toContain(PERMISSIONS.AUSENCIAS_INFORMAR);
    expect(context.permissoes).not.toContain(PERMISSIONS.MANIFESTACOES_CREATE);
    expect(context.alunosImpedidos).toEqual([c.filho.id]);
  });

  it("modo responsavel: so o portal, sem nenhuma permissao de servico", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "RESPONSAVEL");

    const context = await getTenantContext();
    expect(context.modo).toBe("RESPONSAVEL");
    expect(context.ehResponsavel).toBe(true);
    expect(context.perfis).toEqual([ROLE_CODES.RESPONSAVEL]);
    expect(context.permissoes).not.toContain(PERMISSIONS.OCORRENCIAS_CREATE);
    expect(context.permissoes).not.toContain(PERMISSIONS.OCORRENCIAS_READ_SCHOOL);
    expect(context.alunosImpedidos).toEqual([]);
    await expect(
      requirePermission(PERMISSIONS.OCORRENCIAS_CREATE),
    ).rejects.toThrow();
  });

  it("trocar de modo exige a senha; senha errada e negada e auditada", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");

    expect(await escolher(c, "RESPONSAVEL")).toEqual({
      ok: false,
      motivo: "SENHA_OBRIGATORIA",
    });
    expect(await escolher(c, "RESPONSAVEL", "senha-errada-1")).toEqual({
      ok: false,
      motivo: "SENHA_INVALIDA",
    });
    expect(
      (await prisma.sessao.findUniqueOrThrow({ where: { id: c.sessao.id } })).modo,
    ).toBe("SERVICO");
    expect(
      await prisma.auditoria.count({ where: { acao: "TROCA_MODO_NEGADA" } }),
    ).toBe(1);

    expect(await escolher(c, "RESPONSAVEL", c.senha)).toEqual({
      ok: true,
      modo: "RESPONSAVEL",
    });
    const troca = await prisma.auditoria.findFirstOrThrow({
      where: { acao: "TROCA_MODO" },
    });
    expect(troca.modo).toBe("RESPONSAVEL");
  });

  it("conta de um modo so nao pode escolher modo", async () => {
    const colegio = await criarColegio();
    const militar = await criarPerfil(ROLE_CODES.MILITAR, [
      PERMISSIONS.DASHBOARD_ACCESS,
    ]);
    const { usuario } = await criarUsuarioComPerfil({
      colegioId: colegio.id,
      perfilId: militar.id,
    });
    await entrar(usuario.id, colegio.id);
    const sessao = await prisma.sessao.findFirstOrThrow({
      where: { usuarioId: usuario.id },
    });
    expect(
      await aplicarEscolhaDeModo({
        sessaoId: sessao.id,
        usuarioId: usuario.id,
        colegioId: colegio.id,
        modoSolicitado: "RESPONSAVEL",
      }),
    ).toEqual({ ok: false, motivo: "CONTA_DE_UM_MODO" });
  });

  it("auditoria registra o modo em que cada acao ocorreu", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");
    await expect(
      requirePermission(PERMISSIONS.AUDITORIA_READ),
    ).rejects.toThrow();
    const negado = await prisma.auditoria.findFirstOrThrow({
      where: { acao: "ACESSO_NEGADO" },
    });
    expect(negado.modo).toBe("SERVICO");
  });
});

describe("PM-pai - conflito de interesse", () => {
  it("em servico nao comunica ocorrencia contra o proprio filho", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");

    const r = await createOcorrenciaAction(
      idleActionState,
      dadosOcorrencia([c.filho.id]),
    );
    expect(r.status).toBe("error");
    expect(r.message).toContain("Conflito de interesse");
    expect(await prisma.ocorrencia.count()).toBe(0);
    const log = await prisma.auditoria.findFirstOrThrow({
      where: { acao: "CONFLITO_INTERESSE_BLOQUEADO" },
    });
    expect(log.usuarioId).toBe(c.usuario.id);
    expect(log.modo).toBe("SERVICO");
  });

  it("comunicacao com varios alunos, um deles o filho, tambem e barrada", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");
    const r = await createOcorrenciaAction(
      idleActionState,
      dadosOcorrencia([c.outro.id, c.filho.id]),
    );
    expect(r.status).toBe("error");
    expect(await prisma.ocorrencia.count()).toBe(0);
  });

  it("outros alunos continuam normais em servico", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");
    await expect(
      createOcorrenciaAction(idleActionState, dadosOcorrencia([c.outro.id])),
    ).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    expect(await prisma.ocorrencia.count()).toBe(1);
  });

  it("nao atua (solucao) em processo do proprio filho", async () => {
    const c = await cenarioPmPai();
    const outraPessoa = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: c.vinculo ? (await prisma.perfil.findUniqueOrThrow({ where: { codigo: ROLE_CODES.MILITAR } })).id : 0,
    });
    const ocorrencia = await prisma.ocorrencia.create({
      data: {
        colegioId: c.colegio.id,
        comunicanteId: outraPessoa.usuario.id,
        dataOcorrencia: new Date(),
        descricao: "Fato envolvendo o filho do PM.",
        status: "ENVIADA",
      },
    });
    const processo = await prisma.ocorrenciaAluno.create({
      data: {
        ocorrenciaId: ocorrencia.id,
        alunoId: c.filho.id,
        ordem: 1,
        numeroProcesso: unico("P"),
      },
    });
    await escolher(c, "SERVICO");

    const r = await registrarSolucaoAction(
      idleActionState,
      form({
        ocorrenciaAlunoId: processo.id,
        solucao: "Solucao dada pelo proprio pai.",
      }),
    );
    expect(r.status).toBe("error");
    expect(r.message).toContain("Conflito de interesse");
    const depois = await prisma.ocorrenciaAluno.findUniqueOrThrow({
      where: { id: processo.id },
    });
    expect(depois.solucao).toBeNull();
  });

  it("nao enxerga processo do proprio filho nas consultas (escopo)", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");
    const outraPessoa = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: (await prisma.perfil.findUniqueOrThrow({ where: { codigo: ROLE_CODES.MILITAR } })).id,
    });
    for (const aluno of [c.filho, c.outro]) {
      const o = await prisma.ocorrencia.create({
        data: {
          colegioId: c.colegio.id,
          comunicanteId: outraPessoa.usuario.id,
          dataOcorrencia: new Date(),
          descricao: `Fato ${aluno.nome}`,
          status: "ENVIADA",
        },
      });
      await prisma.ocorrenciaAluno.create({
        data: { ocorrenciaId: o.id, alunoId: aluno.id, ordem: 1 },
      });
    }

    const context = await getTenantContext();
    expect(context.permissoes).toContain(PERMISSIONS.OCORRENCIAS_READ_SCHOOL);
    const visiveis = await prisma.ocorrencia.findMany({
      where: escopoOcorrencia(context),
      include: { alunos: true },
    });
    expect(visiveis).toHaveLength(1);
    expect(visiveis[0].alunos[0].alunoId).toBe(c.outro.id);
  });
});

describe("PM-pai - vinculo e protecoes da conta", () => {
  it("vincular militar como responsavel cria o segundo modo na mesma conta", async () => {
    const colegio = await criarColegio();
    const diretor = await criarPerfil(unico("DIR"), [
      PERMISSIONS.DASHBOARD_ACCESS,
      PERMISSIONS.RESPONSAVEIS_MANAGE,
    ]);
    const militar = await criarPerfil(ROLE_CODES.MILITAR, [
      PERMISSIONS.DASHBOARD_ACCESS,
    ]);
    await criarPerfil(ROLE_CODES.RESPONSAVEL, [PERMISSIONS.DASHBOARD_ACCESS]);
    const { usuario: dir } = await criarUsuarioComPerfil({
      colegioId: colegio.id,
      perfilId: diretor.id,
    });
    const { usuario: pm } = await criarUsuarioComPerfil({
      colegioId: colegio.id,
      perfilId: militar.id,
    });
    const aluno = await prisma.aluno.create({
      data: { nome: "Filho", matriculaGeral: unico("MAT") },
    });
    await prisma.alunoVinculoColegio.create({
      data: { alunoId: aluno.id, colegioId: colegio.id },
    });
    await entrar(dir.id, colegio.id);

    const r = await vincularMilitarComoResponsavelAction(
      idleActionState,
      form({
        usuarioId: pm.id,
        matriculaAluno: aluno.matriculaGeral!,
        parentesco: "Pai",
      }),
    );
    expect(r.status).toBe("success");
    const responsavel = await prisma.responsavel.findUniqueOrThrow({
      where: { usuarioId: pm.id },
      include: { alunos: true },
    });
    expect(responsavel.alunos).toHaveLength(1);
    const perfis = await prisma.usuarioColegioPerfil.findMany({
      where: { usuarioColegio: { usuarioId: pm.id } },
      include: { perfil: true },
    });
    expect(perfis.map((p) => p.perfil.codigo).sort()).toEqual(
      [ROLE_CODES.MILITAR, ROLE_CODES.RESPONSAVEL].sort(),
    );
    expect(
      await prisma.auditoria.count({ where: { acao: "VINCULO_PM_PAI" } }),
    ).toBe(1);
  });

  it("editar o usuario pelo cadastro nao apaga o perfil de responsavel", async () => {
    const c = await cenarioPmPai();
    const admin = await criarPerfil(unico("ADM"), [
      PERMISSIONS.DASHBOARD_ACCESS,
      PERMISSIONS.USUARIOS_MANAGE,
    ]);
    const { usuario: quem } = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: admin.id,
    });
    await entrar(quem.id, c.colegio.id);
    const militar = await prisma.perfil.findUniqueOrThrow({
      where: { codigo: ROLE_CODES.MILITAR },
    });

    const r = await updateUsuarioAction(
      idleActionState,
      form({
        id: c.usuario.id,
        nome: "PM Renomeado",
        posto: "",
        username: c.usuario.username!,
        email: "",
        cpf: "",
        password: "",
        perfilId: String(militar.id),
      }),
    );
    expect(r.status).toBe("success");
    const perfis = await prisma.usuarioColegioPerfil.findMany({
      where: { usuarioColegioId: c.vinculo.id },
      include: { perfil: true },
    });
    expect(perfis.map((p) => p.perfil.codigo).sort()).toEqual(
      [ROLE_CODES.MILITAR, ROLE_CODES.RESPONSAVEL].sort(),
    );
  });

  it("hash da senha usado na troca de modo e o da propria conta", async () => {
    const c = await cenarioPmPai();
    await prisma.usuario.update({
      where: { id: c.usuario.id },
      data: { passwordHash: await hashPassword("Outra@Senha123") },
    });
    await escolher(c, "SERVICO");
    expect((await escolher(c, "RESPONSAVEL", c.senha)).ok).toBe(false);
    expect((await escolher(c, "RESPONSAVEL", "Outra@Senha123")).ok).toBe(true);
  });
});

describe("PM-pai - brechas fechadas na revisao (anexos e listas)", () => {
  it("anexo/aviso de filho nao abre em servico; os demais continuam", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");
    const outraPessoa = await criarUsuarioComPerfil({
      colegioId: c.colegio.id,
      perfilId: (await prisma.perfil.findUniqueOrThrow({ where: { codigo: ROLE_CODES.MILITAR } })).id,
    });

    const anexoDe = async (
      ref: Record<string, string>,
      nome: string,
    ) =>
      prisma.anexo.create({
        data: {
          colegioId: c.colegio.id,
          nomeArquivo: nome,
          contentType: "application/pdf",
          tamanhoBytes: 10,
          storagePath: unico(`k/${nome}`),
          enviadoPorId: outraPessoa.usuario.id,
          ...ref,
        },
      });

    const ids: Record<string, string> = {};
    for (const [rotulo, aluno] of [
      ["filho", c.filho],
      ["outro", c.outro],
    ] as const) {
      const o = await prisma.ocorrencia.create({
        data: {
          colegioId: c.colegio.id,
          comunicanteId: outraPessoa.usuario.id,
          dataOcorrencia: new Date(),
          descricao: `Fato ${aluno.nome}`,
          status: "ENVIADA",
        },
      });
      const p = await prisma.ocorrenciaAluno.create({
        data: { ocorrenciaId: o.id, alunoId: aluno.id, ordem: 1 },
      });
      ids[`${rotulo}-ocorrencia`] = (await anexoDe({ ocorrenciaId: o.id }, `${rotulo}-o`)).id;
      ids[`${rotulo}-processo`] = (
        await anexoDe({ ocorrenciaId: o.id, ocorrenciaAlunoId: p.id }, `${rotulo}-p`)
      ).id;
      const aviso = await prisma.avisoAusencia.create({
        data: {
          colegioId: c.colegio.id,
          alunoId: aluno.id,
          responsavelId: c.responsavel.id,
          tipo: "FALTA",
          dataInicio: new Date("2026-12-10"),
          motivo: "Doenca",
        },
      });
      ids[`${rotulo}-aviso`] = (await anexoDe({ avisoAusenciaId: aviso.id }, `${rotulo}-a`)).id;
    }

    const context = await getTenantContext();
    const ctx = {
      ...context,
      permissoes: [...context.permissoes, PERMISSIONS.AUSENCIAS_READ],
    };
    const abertos = new Set(
      (await prisma.anexo.findMany({ where: filtroAnexoLegivel(ctx), select: { id: true } })).map(
        (a) => a.id,
      ),
    );
    expect(abertos.has(ids["outro-ocorrencia"])).toBe(true);
    expect(abertos.has(ids["outro-processo"])).toBe(true);
    expect(abertos.has(ids["outro-aviso"])).toBe(true);
    expect(abertos.has(ids["filho-ocorrencia"])).toBe(false);
    expect(abertos.has(ids["filho-processo"])).toBe(false);
    expect(abertos.has(ids["filho-aviso"])).toBe(false);
  });

  it("listas de ausencias e reconsideracoes omitem o filho", async () => {
    const c = await cenarioPmPai();
    await escolher(c, "SERVICO");
    for (const aluno of [c.filho, c.outro]) {
      await prisma.avisoAusencia.create({
        data: {
          colegioId: c.colegio.id,
          alunoId: aluno.id,
          responsavelId: c.responsavel.id,
          tipo: "FALTA",
          dataInicio: new Date("2026-12-10"),
          motivo: "Doenca",
        },
      });
    }
    const context = await getTenantContext();
    const avisos = await listAvisosEscola(c.colegio.id, {
      status: "TODOS",
      excluirAlunoIds: context.alunosImpedidos,
    });
    expect(avisos.map((a) => a.aluno.id)).toEqual([c.outro.id]);
    expect(await listReconsideracoes(c.colegio.id, false, context.alunosImpedidos)).toEqual([]);
  });
});

describe("PM-pai - acoes de ficha e ausencia", () => {
  async function darPermissoes(codigos: string[]) {
    const perfil = await prisma.perfil.findUniqueOrThrow({
      where: { codigo: ROLE_CODES.MILITAR },
    });
    for (const codigo of codigos) {
      const p = await prisma.permissao.upsert({
        where: { codigo },
        update: {},
        create: { codigo, nome: codigo },
      });
      await prisma.perfilPermissao.upsert({
        where: { perfilId_permissaoId: { perfilId: perfil.id, permissaoId: p.id } },
        update: {},
        create: { perfilId: perfil.id, permissaoId: p.id },
      });
    }
  }

  it("nao gera ficha nem analisa ausencia do proprio filho em servico", async () => {
    const c = await cenarioPmPai();
    await darPermissoes([PERMISSIONS.FICHAS_GENERATE, PERMISSIONS.AUSENCIAS_ANALISAR]);
    await escolher(c, "SERVICO");

    const ficha = await gerarFichaAction(idleActionState, form({ alunoId: c.filho.id }));
    expect(ficha.status).toBe("error");
    expect(ficha.message).toContain("Conflito de interesse");
    expect(await prisma.fichaDisciplinar.count({ where: { alunoId: c.filho.id } })).toBe(0);

    const aviso = await prisma.avisoAusencia.create({
      data: {
        colegioId: c.colegio.id,
        alunoId: c.filho.id,
        responsavelId: c.responsavel.id,
        tipo: "FALTA",
        dataInicio: new Date("2026-12-10"),
        motivo: "Doenca",
      },
    });
    const r = await analisarAusenciaAction(
      idleActionState,
      form({ avisoId: aviso.id, resultado: "ACEITA", parecer: "" }),
    );
    expect(r.status).toBe("error");
    expect(r.message).toContain("Conflito de interesse");
    expect(
      (await prisma.avisoAusencia.findUniqueOrThrow({ where: { id: aviso.id } })).status,
    ).toBe("PENDENTE");
  });
});
