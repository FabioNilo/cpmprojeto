// Unico lugar que converte datas para exibir ou ler (ADR-0002).
// O banco guarda sempre o instante em UTC; a tela, os documentos e os
// formularios falam o horario da Bahia, seja qual for o fuso do servidor.

export const FUSO = "America/Bahia";

// A Bahia nao tem horario de verao (desde 2012): o deslocamento e fixo.
const DESLOCAMENTO = "-03:00";

function formatador(opcoes: Intl.DateTimeFormatOptions) {
  const formato = new Intl.DateTimeFormat("pt-BR", {
    ...opcoes,
    timeZone: FUSO,
  });
  return (valor: Date | string): string => formato.format(new Date(valor));
}

/** 16/12/2026 */
export const formatarData = formatador({ dateStyle: "short" });

/** 16/12/2026, 08:00 */
export const formatarDataHora = formatador({
  dateStyle: "short",
  timeStyle: "short",
});

/** 16/12/2026, 08:00:00 */
export const formatarDataHoraSegundos = formatador({
  dateStyle: "short",
  timeStyle: "medium",
});

const partesBahia = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Instante -> "AAAA-MM-DDTHH:mm" na Bahia (valor de um datetime-local). */
export function paraCampoDataHora(valor: Date): string {
  const p = Object.fromEntries(
    partesBahia.formatToParts(valor).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** "AAAA-MM-DD" do dia na Bahia. */
export function diaBahia(valor: Date = new Date()): string {
  return paraCampoDataHora(valor).slice(0, 10);
}

/** Ano corrente na Bahia: e o ano da numeracao oficial. */
export function anoBahia(valor: Date = new Date()): number {
  return Number(diaBahia(valor).slice(0, 4));
}

const CAMPO = /^(\d{4}-\d{2}-\d{2})(?:T([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?)?$/;

/**
 * Le o valor de um campo `date` ou `datetime-local` como horario da Bahia.
 * Devolve null se o texto nao for uma data que existe.
 */
export function lerCampoBahia(valor: string): Date | null {
  const achado = CAMPO.exec(valor);
  if (!achado) return null;
  const [, dia, hora = "00", minuto = "00"] = achado;
  const data = new Date(`${dia}T${hora}:${minuto}:00${DESLOCAMENTO}`);
  if (Number.isNaN(data.getTime()) || diaBahia(data) !== dia) return null;
  return data;
}
