export const LIMITE_SELECAO_ALUNOS = 80;

export type FiltroSelecao = { serie?: string; sala?: string; termo?: string };

export function temFiltroDeSelecao(filtro: FiltroSelecao): boolean {
  return Boolean(filtro.serie || filtro.sala || filtro.termo?.trim());
}

// Recebe a consulta feita com um item a mais que o limite: e assim que se sabe
// que havia mais alunos sem precisar de um count separado.
export function recortarNoLimite<T>(
  itens: T[],
  limite: number = LIMITE_SELECAO_ALUNOS,
): { alunos: T[]; cortado: boolean } {
  return { alunos: itens.slice(0, limite), cortado: itens.length > limite };
}
