// Para onde ir depois do login. O middleware manda quem nao tem sessao para
// /login?next=<caminho>; aceitar so caminho interno evita redirecionamento
// aberto (ex.: next=//site-externo ou next=https://...).
export function destinoAposLogin(next: unknown): string {
  if (typeof next !== "string") return "/dashboard";
  const valor = next.trim();
  if (
    !valor.startsWith("/") ||
    valor.startsWith("//") ||
    valor.startsWith("/\\") ||
    valor.includes("\\") ||
    /[\u0000-\u001f]/.test(valor) ||
    valor.startsWith("/login") ||
    valor.startsWith("/api/")
  ) {
    return "/dashboard";
  }
  return valor;
}
