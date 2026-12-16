export const FUSO_DO_COLEGIO = "America/Bahia";

// Valor aceito por <input type="datetime-local"> (AAAA-MM-DDTHH:mm), com o
// relogio do fuso do colegio, qualquer que seja o fuso do aparelho.
export function agoraParaDatetimeLocal(
  instante: Date,
  fuso: string = FUSO_DO_COLEGIO,
): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
