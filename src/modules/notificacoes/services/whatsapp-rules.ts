// Regras puras do envio do resumo da comunicacao por WhatsApp (link wa.me).
// Nada aqui grava ou envia: o sistema so monta a mensagem e o link; quem
// envia de fato e a pessoa, no WhatsApp dela.

// Campos automaticos aceitos no modelo do colegio.
export const CAMPOS_MODELO_WHATSAPP = [
  { campo: "{responsavel}", descricao: "nome do responsável" },
  { campo: "{aluno}", descricao: "nome do aluno" },
  { campo: "{numero}", descricao: "número do processo" },
  { campo: "{tipo}", descricao: "tipo da comunicação" },
  { campo: "{data}", descricao: "data do fato" },
  { campo: "{resumo}", descricao: "resumo do fato (editável no envio)" },
  { campo: "{link}", descricao: "link do processo no portal" },
  { campo: "{colegio}", descricao: "nome do colégio" },
] as const;

export const MODELO_WHATSAPP_PADRAO = [
  "Olá, {responsavel}. Aqui é o Corpo de Alunos do {colegio}.",
  "",
  "Registramos a comunicação {numero} ({tipo}) envolvendo {aluno}, referente a {data}:",
  "{resumo}",
  "",
  "Os detalhes, a defesa do discente e a ciência estão no Portal do Responsável: {link}",
].join("\n");

export const MODELO_WHATSAPP_MAX = 2000;
export const MENSAGEM_WHATSAPP_MAX = 3000;

export type DadosMensagemWhatsapp = {
  responsavel: string;
  aluno: string;
  numero: string;
  tipo: string;
  data: string;
  resumo: string;
  link: string;
  colegio: string;
};

const ROTULO_TIPO: Record<string, string> = {
  DISCIPLINAR: "disciplinar",
  FALTA_ESCOLAR: "falta escolar",
  ATRASO_ESCOLAR: "atraso escolar",
};

export function rotuloTipoOcorrencia(tipo: string): string {
  return ROTULO_TIPO[tipo] ?? tipo.toLowerCase();
}

/**
 * Telefone cadastrado -> formato do wa.me (55 + DDD + numero, so digitos).
 * Aceita "(73) 99999-9999", "73999999999", "7399999999", com ou sem 55/0.
 * Devolve null quando nao da para montar um numero brasileiro valido.
 */
export function normalizarTelefoneWhatsapp(
  telefone: string | null | undefined,
): string | null {
  if (!telefone) return null;
  let d = telefone.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    d = d.slice(2);
  }
  if (d.length === 11 || d.length === 12) {
    // Prefixo de operadora/0 de longa distancia: 0 + DDD + numero.
    if (d.startsWith("0")) d = d.slice(1);
  }
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99) return null;
  // Celular (11 digitos) sempre comeca com 9 depois do DDD.
  if (d.length === 11 && d[2] !== "9") return null;
  return `55${d}`;
}

/** Corta o relato num tamanho de mensagem, sem partir palavra. */
export function resumoPadrao(descricao: string, max = 300): string {
  const texto = descricao.replace(/\s+/g, " ").trim();
  if (texto.length <= max) return texto;
  const corte = texto.slice(0, max);
  const ultimoEspaco = corte.lastIndexOf(" ");
  return `${(ultimoEspaco > max * 0.6 ? corte.slice(0, ultimoEspaco) : corte).trimEnd()}…`;
}

/** Troca os campos {x} conhecidos; campos desconhecidos ficam como estao. */
export function montarMensagemWhatsapp(
  modelo: string | null | undefined,
  dados: DadosMensagemWhatsapp,
): string {
  const base = modelo?.trim() ? modelo : MODELO_WHATSAPP_PADRAO;
  return base.replace(/\{(\w+)\}/g, (inteiro, chave: string) =>
    chave in dados ? dados[chave as keyof DadosMensagemWhatsapp] : inteiro,
  );
}

export function urlWhatsapp(telefoneNormalizado: string, mensagem: string): string {
  return `https://wa.me/${telefoneNormalizado}?text=${encodeURIComponent(mensagem)}`;
}

export function linkPortalProcesso(
  appUrl: string | null | undefined,
  processoId: string,
): string {
  const base = (appUrl ?? "").trim().replace(/\/+$/, "");
  return `${base}/meus-filhos/${processoId}`;
}

/** Telefone para exibir: (73) 99999-9999. */
export function formatarTelefone(normalizado: string): string {
  const d = normalizado.startsWith("55") ? normalizado.slice(2) : normalizado;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const meio = resto.length === 9 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, meio)}-${resto.slice(meio)}`;
}
