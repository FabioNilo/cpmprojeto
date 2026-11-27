// Regras puras dos avisos de falta/atraso informados pelo responsavel.

export const TIPOS_AUSENCIA = ["FALTA", "ATRASO"] as const;
export type TipoAusencia = (typeof TIPOS_AUSENCIA)[number];
export type StatusAusencia = "PENDENTE" | "ACEITA" | "NAO_ACEITA";

export const MAX_DIAS_PERIODO = 30;
// Quanto para tras/frente o responsavel pode informar (atestado chega depois;
// falta programada, ex.: cirurgia, pode ser avisada antes).
export const MAX_DIAS_PASSADO = 60;
export const MAX_DIAS_FUTURO = 30;
export const MAX_ANEXOS_AUSENCIA = 3;
export const MOTIVO_MIN = 10;
export const MOTIVO_MAX = 2000;

const DIA_MS = 24 * 60 * 60 * 1000;

/** "AAAA-MM-DD" -> Date em UTC meia-noite (coluna @db.Date). */
export function parseDataISO(valor: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor) {
    return null;
  }
  return d;
}

/** Hoje (fuso da Bahia) como Date UTC meia-noite, para comparar com @db.Date. */
export function hojeBahia(agora = new Date()): Date {
  const iso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bahia",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
  return new Date(`${iso}T00:00:00.000Z`);
}

export function validarAviso(
  input: {
    tipo: TipoAusencia;
    dataInicio: Date;
    dataFim: Date | null;
    horaChegada: string | null;
  },
  hoje: Date,
): string | null {
  const { tipo, dataInicio, dataFim, horaChegada } = input;
  if (dataInicio.getTime() < hoje.getTime() - MAX_DIAS_PASSADO * DIA_MS) {
    return `A data não pode ser anterior a ${MAX_DIAS_PASSADO} dias.`;
  }
  if (dataInicio.getTime() > hoje.getTime() + MAX_DIAS_FUTURO * DIA_MS) {
    return `A data não pode passar de ${MAX_DIAS_FUTURO} dias à frente.`;
  }
  if (tipo === "ATRASO") {
    if (dataFim && dataFim.getTime() !== dataInicio.getTime()) {
      return "Atraso é de um dia só.";
    }
    if (!horaChegada || !/^([01]\d|2[0-3]):[0-5]\d$/.test(horaChegada)) {
      return "Informe o horário de chegada (HH:MM).";
    }
    return null;
  }
  if (dataFim) {
    if (dataFim.getTime() < dataInicio.getTime()) {
      return "A data final não pode ser antes da inicial.";
    }
    const dias = (dataFim.getTime() - dataInicio.getTime()) / DIA_MS + 1;
    if (dias > MAX_DIAS_PERIODO) {
      return `O período pode ter no máximo ${MAX_DIAS_PERIODO} dias.`;
    }
  }
  return null;
}

export function podeAnalisarAviso(status: StatusAusencia): boolean {
  return status === "PENDENTE";
}

const ROTULO_STATUS: Record<StatusAusencia, string> = {
  PENDENTE: "Aguardando análise",
  ACEITA: "Aceita",
  NAO_ACEITA: "Não aceita",
};
export function rotuloStatusAusencia(status: StatusAusencia): string {
  return ROTULO_STATUS[status];
}

export function rotuloTipoAusencia(tipo: TipoAusencia): string {
  return tipo === "FALTA" ? "Falta" : "Atraso";
}

/** Data @db.Date (UTC meia-noite) -> dd/mm/aaaa, sem deslocar o dia. */
export function dataCurta(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(d);
}

export function descreverPeriodo(aviso: {
  tipo: TipoAusencia;
  dataInicio: Date;
  dataFim: Date | null;
  horaChegada: string | null;
}): string {
  if (aviso.tipo === "ATRASO") {
    return `${dataCurta(aviso.dataInicio)}${aviso.horaChegada ? `, chegada às ${aviso.horaChegada}` : ""}`;
  }
  if (aviso.dataFim && aviso.dataFim.getTime() !== aviso.dataInicio.getTime()) {
    return `${dataCurta(aviso.dataInicio)} a ${dataCurta(aviso.dataFim)}`;
  }
  return dataCurta(aviso.dataInicio);
}

export function construirNotificacaoRespostaAusencia(input: {
  tipo: TipoAusencia;
  status: "ACEITA" | "NAO_ACEITA";
  alunoNome: string;
  periodo: string;
}): { titulo: string; mensagem: string } {
  const oQue = input.tipo === "FALTA" ? "falta" : "atraso";
  const resultado = input.status === "ACEITA" ? "aceita" : "não aceita";
  return {
    titulo: `Justificativa de ${oQue} ${resultado}`,
    mensagem: `A justificativa de ${oQue} de ${input.alunoNome} (${input.periodo}) foi ${resultado} pela escola. Veja o parecer no portal.`,
  };
}
