import { PERMISSIONS, ROLE_CODES } from "@/modules/rbac/permissions";

// Permissoes que NUNCA podem ser delegadas a um chefe de setor, mesmo por
// administrador: gestao de colegios/usuarios/perfis (escalada de privilegio),
// troca de colegio (rompe o escopo) e as exclusivas do portal do responsavel.
export const PERMISSOES_NAO_DELEGAVEIS: readonly string[] = [
  PERMISSIONS.COLEGIOS_MANAGE,
  PERMISSIONS.USUARIOS_MANAGE,
  PERMISSIONS.RBAC_MANAGE,
  PERMISSIONS.TENANCY_SWITCH,
  PERMISSIONS.AUSENCIAS_INFORMAR,
];

// A base do chefe de setor ja vem do perfil; nao e uma escolha.
export const PERMISSAO_BASE_CHEFE = PERMISSIONS.DASHBOARD_ACCESS;

export function permissoesDelegaveis(todas: readonly string[]): string[] {
  return todas.filter(
    (codigo) =>
      codigo !== PERMISSAO_BASE_CHEFE &&
      !PERMISSOES_NAO_DELEGAVEIS.includes(codigo),
  );
}

export type ResultadoConcessao =
  | { ok: true; permissoes: string[] }
  | {
      ok: false;
      motivo:
        | "AUTO_CONCESSAO"
        | "NAO_DELEGAVEL"
        | "ACIMA_DA_ALCADA"
        | "PERMISSAO_DESCONHECIDA";
      permissoes: string[];
    };

// Regras de concessao (anti-escalada):
//  - ninguem altera as proprias permissoes (autor === alvo);
//  - so se concede o que o autor ja possui;
//  - permissoes nao delegaveis sao sempre recusadas;
//  - codigo fora do catalogo e recusado.
export function validarConcessao(input: {
  autorId: string;
  alvoId: string;
  permissoesDoAutor: readonly string[];
  solicitadas: readonly string[];
  catalogo: readonly string[];
}): ResultadoConcessao {
  const solicitadas = [...new Set(input.solicitadas)].filter(
    (c) => c !== PERMISSAO_BASE_CHEFE,
  );

  if (input.autorId === input.alvoId) {
    return { ok: false, motivo: "AUTO_CONCESSAO", permissoes: solicitadas };
  }

  const desconhecida = solicitadas.filter((c) => !input.catalogo.includes(c));
  if (desconhecida.length > 0) {
    return {
      ok: false,
      motivo: "PERMISSAO_DESCONHECIDA",
      permissoes: desconhecida,
    };
  }

  const naoDelegavel = solicitadas.filter((c) =>
    PERMISSOES_NAO_DELEGAVEIS.includes(c),
  );
  if (naoDelegavel.length > 0) {
    return { ok: false, motivo: "NAO_DELEGAVEL", permissoes: naoDelegavel };
  }

  const acima = solicitadas.filter((c) => !input.permissoesDoAutor.includes(c));
  if (acima.length > 0) {
    return { ok: false, motivo: "ACIMA_DA_ALCADA", permissoes: acima };
  }

  return { ok: true, permissoes: solicitadas };
}

// Permissoes efetivas do usuario: as do perfil + as concedidas individualmente.
// As individuais so contam para CHEFE_DE_SETOR (linhas orfas de quem mudou de
// perfil ficam dormentes, nunca ativas).
export function permissoesEfetivas(input: {
  perfis: readonly string[];
  doPerfil: readonly string[];
  concedidas: readonly string[];
}): string[] {
  const conjunto = new Set(input.doPerfil);
  if (input.perfis.includes(ROLE_CODES.CHEFE_DE_SETOR)) {
    for (const codigo of input.concedidas) {
      if (!PERMISSOES_NAO_DELEGAVEIS.includes(codigo)) conjunto.add(codigo);
    }
  }
  return [...conjunto];
}

export const MENSAGENS_CONCESSAO: Record<string, string> = {
  AUTO_CONCESSAO: "Você não pode alterar as próprias permissões.",
  NAO_DELEGAVEL: "Há permissão que não pode ser delegada a chefe de setor.",
  ACIMA_DA_ALCADA: "Você só pode conceder permissões que você mesmo possui.",
  PERMISSAO_DESCONHECIDA: "Permissão desconhecida.",
};
