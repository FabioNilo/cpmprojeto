import type { PDFFont } from "pdf-lib";

const ASPAS_SIMPLES = /[‘’‚‛]/g;
const ASPAS_DUPLAS = /[“”„‟]/g;
const TRACOS = /[‐-―−]/g;
const RETICENCIAS = /…/g;
const ESPACOS_ESPECIAIS = /[    ]/g;
const BULLETS = /[•●▪·]/g;
const FORA_LATIN1 = /[^ -ÿ]/g;

// pdf-lib com fontes padrao usa WinAnsi (Latin-1). Normaliza caracteres
// tipograficos e remove o que estiver fora do Latin-1 imprimivel.
// Nao preserva quebras de linha: quem chama trata "\n" antes.
export function sanitizar(texto: string): string {
  return texto
    .replace(ASPAS_SIMPLES, "'")
    .replace(ASPAS_DUPLAS, '"')
    .replace(TRACOS, "-")
    .replace(RETICENCIAS, "...")
    .replace(ESPACOS_ESPECIAIS, " ")
    .replace(BULLETS, "-")
    .replace(FORA_LATIN1, "");
}

export function quebrarLinhas(
  texto: string,
  font: PDFFont,
  size: number,
  larguraMax: number,
): string[] {
  const linhas: string[] = [];
  for (const bruto of texto.split("\n").map(sanitizar)) {
    const palavras = bruto.split(/\s+/).filter(Boolean);
    if (palavras.length === 0) {
      linhas.push("");
      continue;
    }
    let atual = "";
    for (const palavra of palavras) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (font.widthOfTextAtSize(tentativa, size) <= larguraMax) {
        atual = tentativa;
      } else {
        if (atual) linhas.push(atual);
        atual = palavra;
      }
    }
    if (atual) linhas.push(atual);
  }
  return linhas;
}
