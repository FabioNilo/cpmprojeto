// Conflito de interesse: quem e responsavel por um aluno nao atua, como
// servidor, em nada que envolva esse aluno (comunicar, analisar, decidir,
// sancionar, ver o processo). Vale para qualquer perfil de servico.
export const MENSAGEM_CONFLITO_INTERESSE =
  "Conflito de interesse: você é responsável por este aluno e não pode atuar nele em modo serviço.";

export function conflitaComAlunos(
  alunosImpedidos: readonly string[],
  alunoIds: readonly string[],
): boolean {
  if (alunosImpedidos.length === 0 || alunoIds.length === 0) return false;
  const impedidos = new Set(alunosImpedidos);
  return alunoIds.some((id) => impedidos.has(id));
}

export function alunoImpedido(
  alunosImpedidos: readonly string[] | undefined,
  alunoId: string,
): boolean {
  return (alunosImpedidos ?? []).includes(alunoId);
}
