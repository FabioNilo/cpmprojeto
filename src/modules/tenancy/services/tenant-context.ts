import "server-only";

import { cache } from "react";

import { redirect } from "next/navigation";

import { prisma } from "@/db/prisma";
import {
  type ModoAcesso,
  perfisDoModo,
  resolverModo,
} from "@/modules/auth/services/modo-acesso";
import { limiteDaSessao } from "@/modules/auth/services/sessao-regras";
import { requireSession } from "@/modules/auth/services/session-service";
import { permissoesEfetivas } from "@/modules/chefe-setor/services/chefe-setor-rules";

import { TERMO_RESPONSAVEL_VERSAO } from "@/modules/responsaveis/termo";

export type TenantContext = {
  usuarioId: string;
  colegioId: string;
  colegioNome: string;
  // Quem esta logado, para a faixa fixa do topo.
  usuarioNome: string;
  usuarioPosto: string | null;
  perfisNomes: string[];
  // Fim da sessao (ISO) e hora do servidor no momento do render.
  sessaoFimEm: string;
  perfis: string[];
  permissoes: string[];
  // Portal do responsavel.
  ehResponsavel: boolean;
  onboardingPendente: boolean;
  // PM-pai: a senha ja e a dele (usa no modo servico); no primeiro acesso como
  // responsavel so precisa aceitar o termo, sem trocar a senha.
  onboardingSoTermo: boolean;
  // PM-pai: modo da sessao (SERVICO/RESPONSAVEL) e modos que a conta permite.
  modo: ModoAcesso;
  modosDisponiveis: ModoAcesso[];
  // Alunos de quem o usuario e responsavel (so preenchido em modo servico):
  // conflito de interesse - ele nao atua nesses alunos como servidor.
  alunosImpedidos: string[];
  // Nome do setor (chefe de setor).
  setor: string | null;
};

export const getTenantContext = cache(async (): Promise<TenantContext> => {
  const session = await requireSession();
  const vinculo = await prisma.usuarioColegio.findUnique({
    where: {
      usuarioId_colegioId: {
        usuarioId: session.usuarioId,
        colegioId: session.colegioAtivoId,
      },
    },
    include: {
      usuario: {
        select: {
          nome: true,
          posto: true,
          mudarSenhaObrigatoria: true,
          termoResponsavelAceitoEm: true,
          termoResponsavelVersao: true,
          responsavel: { select: { id: true } },
        },
      },
      permissoes: { select: { permissao: { select: { codigo: true } } } },
      perfis: {
        include: {
          perfil: {
            include: {
              permissoes: {
                include: {
                  permissao: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!vinculo || !vinculo.ativo) {
    redirect("/login");
  }

  const todosPerfis = vinculo.perfis.map(
    (usuarioColegioPerfil) => usuarioColegioPerfil.perfil.codigo,
  );
  const resolucao = resolverModo({
    perfis: todosPerfis,
    temRegistroResponsavel: vinculo.usuario.responsavel !== null,
    modoSessao: session.modo,
  });

  // Conta dupla (PM-pai) que ainda nao escolheu o modo: nada funciona antes.
  if (resolucao.precisaEscolher || resolucao.modo === null) {
    redirect("/escolher-modo");
  }

  const modo = resolucao.modo;
  const ehResponsavel = modo === "RESPONSAVEL";
  const termoOk =
    vinculo.usuario.termoResponsavelAceitoEm !== null &&
    vinculo.usuario.termoResponsavelVersao === TERMO_RESPONSAVEL_VERSAO;
  const contaDeDoisModos = resolucao.modosDisponiveis.length > 1;
  const onboardingPendente =
    ehResponsavel &&
    (!termoOk || (!contaDeDoisModos && vinculo.usuario.mudarSenhaObrigatoria));

  // Isolamento entre modos: so contam os perfis do modo da sessao. Contas de um
  // modo so (todas as de hoje) mantem exatamente os perfis que sempre tiveram.
  const perfis = resolucao.modosDisponiveis.length > 1
    ? perfisDoModo(todosPerfis, modo)
    : todosPerfis;
  const permissoesDosPerfis = new Set<string>();

  for (const usuarioColegioPerfil of vinculo.perfis) {
    if (!perfis.includes(usuarioColegioPerfil.perfil.codigo)) continue;
    for (const perfilPermissao of usuarioColegioPerfil.perfil.permissoes) {
      permissoesDosPerfis.add(perfilPermissao.permissao.codigo);
    }
  }

  const permissoes = permissoesEfetivas({
    perfis,
    doPerfil: [...permissoesDosPerfis],
    concedidas: vinculo.permissoes.map((p) => p.permissao.codigo),
  });

  let alunosImpedidos: string[] = [];
  if (!ehResponsavel && vinculo.usuario.responsavel) {
    const vinculos = await prisma.alunoResponsavel.findMany({
      where: { responsavelId: vinculo.usuario.responsavel.id },
      select: { alunoId: true },
    });
    alunosImpedidos = vinculos.map((v) => v.alunoId);
  }

  return {
    usuarioId: session.usuarioId,
    colegioId: session.colegioAtivoId,
    colegioNome: session.colegioAtivo.nome,
    usuarioNome: vinculo.usuario.nome,
    usuarioPosto: vinculo.usuario.posto,
    perfisNomes: vinculo.perfis.map((x) => x.perfil.nome),
    sessaoFimEm: limiteDaSessao(session).toISOString(),
    perfis,
    permissoes,
    ehResponsavel,
    onboardingPendente,
    onboardingSoTermo: contaDeDoisModos,
    modo,
    modosDisponiveis: resolucao.modosDisponiveis,
    alunosImpedidos,
    setor: vinculo.setor,
  };
});
