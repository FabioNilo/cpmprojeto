export type UsuarioOpcao = { id: string; nome: string };

// Opcoes do select "Usuario": homonimos ganham o inicio do id para serem
// distinguiveis, e o id ja filtrado nunca some da lista.
export function opcoesDeUsuario(
  usuarios: UsuarioOpcao[],
  selecionadoId?: string,
): Array<{ value: string; label: string }> {
  const vezes = new Map<string, number>();
  for (const u of usuarios) vezes.set(u.nome, (vezes.get(u.nome) ?? 0) + 1);

  const opcoes = usuarios.map((u) => ({
    value: u.id,
    label: vezes.get(u.nome)! > 1 ? `${u.nome} (${u.id.slice(0, 8)})` : u.nome,
  }));
  if (selecionadoId && !usuarios.some((u) => u.id === selecionadoId)) {
    opcoes.push({
      value: selecionadoId,
      label: `Usuário sem registros (${selecionadoId.slice(0, 8)})`,
    });
  }
  return [{ value: "", label: "Todos" }, ...opcoes];
}
