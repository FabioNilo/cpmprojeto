import { describe, expect, it, vi } from "vitest";

const contexto = vi.hoisted(() => ({
  colegioId: "",
  permissoes: [] as string[],
}));

vi.mock("@/modules/tenancy/services/tenant-context", () => ({
  getTenantContext: async () => contexto,
}));

import { prisma } from "@/db/prisma";
import { buscarAlunosParaSelecaoAction } from "@/modules/alunos/actions/buscar-alunos-action";
import { LIMITE_SELECAO_ALUNOS } from "@/modules/alunos/services/selecao-alunos";
import { listComportamento } from "@/modules/disciplina/queries/list-comportamento";
import { PERMISSIONS } from "@/modules/rbac/permissions";
import { listUsuariosAuditados } from "@/modules/usuarios/queries/list-usuarios-auditados";

import {
  criarColegio,
  criarPerfil,
  criarUsuarioComPerfil,
} from "./helpers/factories";

async function criarAlunos(colegioId: string, total: number, prefixo = "Aluno") {
  for (let i = 1; i <= total; i += 1) {
    await prisma.aluno.create({
      data: {
        nome: `${prefixo} ${String(i).padStart(3, "0")}`,
        vinculosColegio: { create: { colegioId, status: "ATIVO" } },
      },
    });
  }
}

describe("listas usadas no celular", () => {
  it("item 4: comportamento pagina de 25 em 25 com contagens do recorte todo", async () => {
    const colegio = await criarColegio();
    await criarAlunos(colegio.id, 31);

    const primeira = await listComportamento(colegio.id, {}, 1);
    const segunda = await listComportamento(colegio.id, {}, 2);
    const alem = await listComportamento(colegio.id, {}, 99);

    expect(primeira.linhas).toHaveLength(25);
    expect(segunda.linhas).toHaveLength(6);
    expect(primeira).toMatchObject({ totalAlunos: 31, totalPaginas: 2 });
    expect(segunda).toMatchObject({ totalAlunos: 31, paginaAtual: 2 });
    expect(alem.paginaAtual).toBe(2);
    const ids = [...primeira.linhas, ...segunda.linhas].map((l) => l.aluno.id);
    expect(new Set(ids).size).toBe(31);

    const filtrado = await listComportamento(colegio.id, { termo: "Aluno 00" });
    expect(filtrado).toMatchObject({ totalAlunos: 9, totalPaginas: 1 });
  });

  it("item 2: a busca para selecao informa quando corta em 80", async () => {
    const colegio = await criarColegio();
    await criarAlunos(colegio.id, LIMITE_SELECAO_ALUNOS + 1);

    contexto.colegioId = colegio.id;
    contexto.permissoes = [PERMISSIONS.ALUNOS_READ];

    const resultado = await buscarAlunosParaSelecaoAction({ termo: "Aluno" });

    expect(resultado.cortado).toBe(true);
    expect(resultado.alunos).toHaveLength(80);
  });

  it("item 5: nomes do filtro sao so os de quem e do colegio ativo (LGPD)", async () => {
    const colegio = await criarColegio();
    const outro = await criarColegio();
    const perfil = await criarPerfil("MILITAR");
    const criar = async (username: string, colegioId: string) =>
      (await criarUsuarioComPerfil({ colegioId, perfilId: perfil.id, username }))
        .usuario;
    const daqui = await criar("daqui", colegio.id);
    const global = await criar("global", colegio.id);
    const fora = await criar("fora", outro.id);
    const globalDeFora = await criar("globaldefora", outro.id);
    await criar("semregistro", colegio.id);
    await prisma.auditoria.createMany({
      data: [
        { usuarioId: daqui.id, colegioId: colegio.id, acao: "A" },
        { usuarioId: daqui.id, colegioId: colegio.id, acao: "B" },
        { usuarioId: global.id, colegioId: null, acao: "LOGIN" },
        { usuarioId: fora.id, colegioId: outro.id, acao: "A" },
        { usuarioId: globalDeFora.id, colegioId: null, acao: "LOGIN_FALHA" },
      ],
    });

    const nomes = (await listUsuariosAuditados(colegio.id)).map((u) => u.nome);

    expect(nomes).toEqual(["daqui", "global"]);
  });
});
