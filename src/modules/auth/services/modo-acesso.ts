import { ROLE_CODES } from "@/modules/rbac/permissions";

// PM-pai: o policial militar que trabalha na escola e tambem e responsavel por
// aluno entra por UMA conta, em UM de dois modos por sessao. Os modos nunca se
// misturam: no modo SERVICO so valem os perfis de servico; no modo RESPONSAVEL
// so o perfil RESPONSAVEL (portal, apenas os filhos).
export const MODOS = {
  SERVICO: "SERVICO",
  RESPONSAVEL: "RESPONSAVEL",
} as const;

export type ModoAcesso = (typeof MODOS)[keyof typeof MODOS];

export function ehModoValido(valor: unknown): valor is ModoAcesso {
  return valor === MODOS.SERVICO || valor === MODOS.RESPONSAVEL;
}

export type ResolucaoModo = {
  // Modo efetivo da sessao; nulo so quando a conta e dupla e ainda nao escolheu.
  modo: ModoAcesso | null;
  modosDisponiveis: ModoAcesso[];
  precisaEscolher: boolean;
};

export function resolverModo(input: {
  perfis: readonly string[];
  temRegistroResponsavel: boolean;
  modoSessao: string | null | undefined;
}): ResolucaoModo {
  const servico = input.perfis.some((p) => p !== ROLE_CODES.RESPONSAVEL);
  const perfilResponsavel = input.perfis.includes(ROLE_CODES.RESPONSAVEL);

  // Sem registro de responsavel: conta de servico, como sempre foi.
  if (!input.temRegistroResponsavel) {
    return {
      modo: MODOS.SERVICO,
      modosDisponiveis: [MODOS.SERVICO],
      precisaEscolher: false,
    };
  }

  const dupla = servico && perfilResponsavel;

  // Responsavel puro (comportamento anterior): portal apenas.
  if (!dupla) {
    return {
      modo: MODOS.RESPONSAVEL,
      modosDisponiveis: [MODOS.RESPONSAVEL],
      precisaEscolher: false,
    };
  }

  const modo = ehModoValido(input.modoSessao) ? input.modoSessao : null;
  return {
    modo,
    modosDisponiveis: [MODOS.SERVICO, MODOS.RESPONSAVEL],
    precisaEscolher: modo === null,
  };
}

// Perfis validos no modo da sessao (isolamento entre os modos).
export function perfisDoModo(
  perfis: readonly string[],
  modo: ModoAcesso | null,
): string[] {
  if (modo === MODOS.RESPONSAVEL) {
    return perfis.filter((p) => p === ROLE_CODES.RESPONSAVEL);
  }
  if (modo === MODOS.SERVICO) {
    return perfis.filter((p) => p !== ROLE_CODES.RESPONSAVEL);
  }
  return [];
}

export function rotuloModo(modo: ModoAcesso): string {
  return modo === MODOS.SERVICO ? "Modo serviço (militar)" : "Modo responsável";
}
