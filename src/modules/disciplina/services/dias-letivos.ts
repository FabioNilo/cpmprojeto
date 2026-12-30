// Contagem de DIAS LETIVOS do afastamento cautelar (resposta da empresa,
// dez/2026: 5 dias letivos, uma unica prorrogacao por igual periodo).
// Dia letivo = segunda a sexta que nao seja feriado nacional, 2 de julho
// (Bahia), Sexta-feira Santa nem dia nao letivo cadastrado pela direcao.
// Funcoes puras: trabalham com chaves "AAAA-MM-DD" do dia na Bahia.

export const DIAS_LETIVOS_AFASTAMENTO = 5;

const LIMITE_BUSCA_DIAS = 400;

type Chave = string;

function paraUtc(chave: Chave): Date {
  const [a, m, d] = chave.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

function paraChave(data: Date): Chave {
  return data.toISOString().slice(0, 10);
}

export function somarDias(chave: Chave, dias: number): Chave {
  const data = paraUtc(chave);
  data.setUTCDate(data.getUTCDate() + dias);
  return paraChave(data);
}

/** Domingo de Pascoa (algoritmo de Meeus/Jones/Butcher). */
function pascoa(ano: number): Chave {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return paraChave(new Date(Date.UTC(ano, mes - 1, dia)));
}

const cacheFeriados = new Map<number, Map<Chave, string>>();

/** Feriados que sempre valem: nacionais, Sexta-feira Santa e 2 de julho. */
export function feriadosPadrao(ano: number): Map<Chave, string> {
  const guardado = cacheFeriados.get(ano);
  if (guardado) return guardado;
  const f = (mes: number, dia: number) =>
    `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  const mapa = new Map<Chave, string>([
    [f(1, 1), "Confraternização Universal"],
    [f(4, 21), "Tiradentes"],
    [f(5, 1), "Dia do Trabalho"],
    [f(7, 2), "Independência da Bahia"],
    [f(9, 7), "Independência do Brasil"],
    [f(10, 12), "Nossa Senhora Aparecida"],
    [f(11, 2), "Finados"],
    [f(11, 15), "Proclamação da República"],
    [f(11, 20), "Consciência Negra"],
    [f(12, 25), "Natal"],
    [somarDias(pascoa(ano), -2), "Sexta-feira Santa"],
  ]);
  cacheFeriados.set(ano, mapa);
  return mapa;
}

export function nomeFeriadoPadrao(chave: Chave): string | null {
  return feriadosPadrao(Number(chave.slice(0, 4))).get(chave) ?? null;
}

export function ehDiaLetivo(chave: Chave, naoLetivos: ReadonlySet<Chave>): boolean {
  const diaSemana = paraUtc(chave).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) return false;
  if (nomeFeriadoPadrao(chave)) return false;
  return !naoLetivos.has(chave);
}

/**
 * Os `quantos` primeiros dias letivos a partir de `inicio` (inclusive).
 * O ultimo da lista e o dia em que o periodo termina.
 */
export function proximosDiasLetivos(
  inicio: Chave,
  quantos: number,
  naoLetivos: ReadonlySet<Chave>,
): Chave[] {
  const achados: Chave[] = [];
  let atual = inicio;
  for (let i = 0; i < LIMITE_BUSCA_DIAS && achados.length < quantos; i += 1) {
    if (ehDiaLetivo(atual, naoLetivos)) achados.push(atual);
    atual = somarDias(atual, 1);
  }
  if (achados.length < quantos) {
    throw new Error("DIAS_LETIVOS_INSUFICIENTES");
  }
  return achados;
}

/** Ultimo instante (23:59:59.999, horario da Bahia) do dia. */
export function fimDoDia(chave: Chave): Date {
  return new Date(`${chave}T23:59:59.999-03:00`);
}

/** Periodo inicial: 5 dias letivos a partir do dia de inicio. */
export function calcularFimInicial(
  inicio: Chave,
  naoLetivos: ReadonlySet<Chave>,
): { fim: Date; ultimoDia: Chave } {
  const dias = proximosDiasLetivos(inicio, DIAS_LETIVOS_AFASTAMENTO, naoLetivos);
  const ultimoDia = dias[dias.length - 1];
  return { fim: fimDoDia(ultimoDia), ultimoDia };
}

/** Prorrogacao: mais 5 dias letivos, a partir do dia seguinte ao fim atual. */
export function calcularFimProrrogado(
  ultimoDiaAtual: Chave,
  naoLetivos: ReadonlySet<Chave>,
): { fim: Date; ultimoDia: Chave } {
  return calcularFimInicial(somarDias(ultimoDiaAtual, 1), naoLetivos);
}
