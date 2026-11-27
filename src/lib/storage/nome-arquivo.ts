// Nome de arquivo seguro para guardar e exibir: so ASCII imprimivel, sem
// caracteres de caminho, ate 120 caracteres.
export function nomeSeguro(nome: string): string {
  return (
    nome
      .normalize("NFKD")
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/[^\w.\- ]+/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "arquivo"
  );
}
