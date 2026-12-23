// Unico lugar que traduz codigos do banco (ENVIADA, PENDENTE, DISCIPLINAR...)
// para texto legivel nas telas. Codigo desconhecido vira texto legivel
// ("EM_REVISAO" vira "Em revisao"),
// nunca o codigo cru com sublinhado.

type Tabela = Record<string, string>;

export const ROTULOS_STATUS_OCORRENCIA = {
  RASCUNHO: "Rascunho",
  ENVIADA: "Enviada",
  EM_AVERIGUACAO: "Em averiguação",
  AGUARDANDO_MANIFESTACAO: "Aguardando manifestação",
  AGUARDANDO_CIENCIA: "Aguardando ciência",
  EM_ANALISE: "Em análise",
  DECIDIDA: "Decidida",
  ENCERRADA: "Encerrada",
  ARQUIVADA: "Arquivada",
} as const;

const TABELAS: Record<string, Tabela> = {
  statusOcorrencia: ROTULOS_STATUS_OCORRENCIA,
  statusProcesso: {
    PENDENTE: "Aguardando análise",
    JUSTIFICADO: "Justificado",
    PROCEDENTE: "Procedente",
    IMPROCEDENTE: "Improcedente",
    ARQUIVADO: "Arquivado",
  },
  tipoOcorrencia: {
    DISCIPLINAR: "Disciplinar",
    FALTA_ESCOLAR: "Falta escolar",
    ATRASO_ESCOLAR: "Atraso escolar",
  },
  tipoManifestacao: {
    JUSTIFICACAO: "Justificativa",
    DEFESA: "Defesa",
    ESCLARECIMENTO: "Esclarecimento",
    COMPLEMENTACAO: "Complementação",
  },
  natureza: {
    LEVE: "Leve",
    MEDIA: "Média",
    GRAVE: "Grave",
    ELIMINATORIA: "Eliminatória",
  },
  statusSancao: {
    ATIVA: "Ativa",
    SUSPENSA: "Suspensa",
    ANULADA: "Anulada",
    CUMPRIDA: "Cumprida",
  },
  statusReconsideracao: {
    PENDENTE: "Aguardando decisão",
    DEFERIDA: "Deferida",
    INDEFERIDA: "Indeferida",
    ENCERRADA: "Encerrada",
  },
  statusAfastamento: {
    ATIVO: "Ativo",
    PRORROGADO: "Prorrogado",
    ENCERRADO: "Encerrado",
    REVOGADO: "Revogado",
  },
  statusSindicancia: {
    INSTAURADA: "Instaurada",
    EM_ANDAMENTO: "Em andamento",
    CONCLUIDA: "Concluída",
    ARQUIVADA: "Arquivada",
  },
  statusConselho: {
    INSTAURADO: "Instaurado",
    EM_SESSAO: "Em sessão",
    CONCLUIDO: "Concluído",
  },
  statusAusencia: {
    PENDENTE: "Aguardando análise",
    ACEITA: "Aceita",
    NAO_ACEITA: "Não aceita",
  },
  tipoAusencia: {
    FALTA: "Falta",
    ATRASO: "Atraso",
  },
  resultadoDecisao: {
    PROCEDENTE: "Procedente",
    IMPROCEDENTE: "Improcedente",
    ARQUIVADO: "Arquivado",
    ENCAMINHADO_SINDICANCIA: "Encaminhado à sindicância",
  },
  meioCiencia: {
    PORTAL: "Portal",
    PRESENCIAL: "Presencial",
    TELEFONE: "Telefone",
    RECUSA: "Recusa",
    WHATSAPP: "WhatsApp",
  },
};

export type TipoRotulo = keyof typeof TABELAS;

/** "EM_REVISAO" -> "Em revisao": ultimo recurso para codigo nao mapeado. */
function legivel(codigo: string): string {
  const texto = codigo.toLowerCase().replace(/_/g, " ").trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Texto em portugues para um codigo. Vazio/nulo devolve "-". */
export function rotulo(
  tipo: TipoRotulo,
  codigo: string | null | undefined,
): string {
  if (!codigo) return "-";
  return TABELAS[tipo]?.[codigo] ?? legivel(codigo);
}
