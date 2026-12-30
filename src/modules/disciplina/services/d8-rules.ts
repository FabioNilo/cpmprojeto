// Afastamento cautelar (respostas da empresa, dez/2026): 5 dias LETIVOS, uma
// unica prorrogacao por igual periodo, so Diretor PM, so em falta de natureza
// eliminatoria, sem sindicancia previa, encerra sozinho, NAO e sancao e nao
// gera falta nem perda de pontos. A contagem esta em dias-letivos.ts.
export type StatusAfastamento = "ATIVO" | "PRORROGADO" | "ENCERRADO" | "REVOGADO";
export type StatusSindicancia =
  | "INSTAURADA"
  | "EM_ANDAMENTO"
  | "CONCLUIDA"
  | "ARQUIVADA";
export type StatusConselho = "INSTAURADO" | "EM_SESSAO" | "CONCLUIDO";

type NaturezaFalta = "LEVE" | "MEDIA" | "GRAVE" | "ELIMINATORIA";

/**
 * O afastamento so cabe em falta de natureza eliminatoria. Como a urgencia vem
 * antes do enquadramento formal, vale o motivo sugerido na comunicacao OU algum
 * enquadramento vigente do processo.
 */
export function permiteAfastamentoPorNatureza(dados: {
  motivoSugeridoNatureza: NaturezaFalta | null;
  enquadramentos: Array<{ natureza: NaturezaFalta; revogadoEm: Date | null }>;
}): boolean {
  if (dados.motivoSugeridoNatureza === "ELIMINATORIA") return true;
  return dados.enquadramentos.some(
    (e) => e.natureza === "ELIMINATORIA" && e.revogadoEm === null,
  );
}

export function podeProrrogarAfastamento(status: StatusAfastamento): boolean {
  return status === "ATIVO";
}

export function podeEncerrarAfastamento(status: StatusAfastamento): boolean {
  return status === "ATIVO" || status === "PRORROGADO";
}

export function podeAvancarSindicancia(status: StatusSindicancia): boolean {
  return status === "INSTAURADA";
}

export function podeConcluirSindicancia(status: StatusSindicancia): boolean {
  return status === "INSTAURADA" || status === "EM_ANDAMENTO";
}

// Regra do Fabio (dez/2026): so uma sindicancia por caso (ocorrencia) e o
// conselho disciplinar so depois de a sindicancia estar concluida. O tramite em
// si ocorre fora do sistema; aqui fica o registro para acompanhamento.
export function podeInstaurarSindicancia(
  sindicanciasDoCaso: Array<{ status: StatusSindicancia }>,
): boolean {
  return sindicanciasDoCaso.length === 0;
}

export function podeInstaurarConselho(
  sindicanciasDoCaso: Array<{ status: StatusSindicancia }>,
): boolean {
  return sindicanciasDoCaso.some((s) => s.status === "CONCLUIDA");
}

export function podeConcluirConselho(status: StatusConselho): boolean {
  return status === "INSTAURADO" || status === "EM_SESSAO";
}

export function formatarNumeroSindicancia(
  codigoColegio: string,
  ano: number,
  sequencial: number,
): string {
  return `${codigoColegio}-SIND/${ano}/${String(sequencial).padStart(4, "0")}`;
}

export function formatarNumeroConselho(
  codigoColegio: string,
  ano: number,
  sequencial: number,
): string {
  return `${codigoColegio}-CD/${ano}/${String(sequencial).padStart(4, "0")}`;
}
