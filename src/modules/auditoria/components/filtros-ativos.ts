import type { AuditoriaFilter } from "../schemas/auditoria-filter-schema";

export function temFiltroAtivo(filtros: AuditoriaFilter): boolean {
  const { acao, entidade, usuarioId, de, ate } = filtros;
  return Boolean(acao || entidade || usuarioId || de || ate);
}
