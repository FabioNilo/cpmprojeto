// Regra da sessao (decisao do Fabio): expira apos 30 minutos SEM ATIVIDADE.
// Cada uso renova o prazo (ate o teto absoluto de 12 h desde o login, para
// que uma sessao esquecida aberta nunca viva para sempre). Funcoes puras, sem
// I/O, para poderem ser usadas no servidor, no middleware (edge) e testadas
// sem banco.

export const SESSAO_DURACAO_MS = 30 * 60 * 1000;
export const SESSAO_MAXIMA_MS = 12 * 60 * 60 * 1000;
export const AVISO_RESTANTE_MS = 5 * 60 * 1000;
// A renovacao grava no banco no maximo uma vez por este intervalo.
export const RENOVACAO_MIN_INTERVALO_MS = 60 * 1000;

export const MOTIVO_SESSAO_EXPIRADA = "expirada";
export const MENSAGEM_SESSAO_EXPIRADA = "Sua sessão expirou. Entre novamente.";

// Cookie auxiliar (nao e segredo e nao autoriza nada): guarda o teto absoluto
// da sessao para o middleware distinguir "expirou" de "nunca entrou" e barrar
// cedo, sem consultar o banco. A decisao valida e sempre a do banco.
export const MARCADOR_FIM_COOKIE = "cpm_sessao_fim";

/** Prazo de 30 minutos a partir de um instante (login ou ultima atividade). */
export function fimDaSessao(base: Date): Date {
  return new Date(base.getTime() + SESSAO_DURACAO_MS);
}

/** Teto absoluto: 12 h desde o login. */
export function tetoDaSessao(criadaEm: Date): Date {
  return new Date(criadaEm.getTime() + SESSAO_MAXIMA_MS);
}

type DadosSessao = {
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

function limiteMs(sessao: Pick<DadosSessao, "createdAt" | "expiresAt">): number {
  return Math.min(
    tetoDaSessao(sessao.createdAt).getTime(),
    sessao.expiresAt.getTime(),
  );
}

/** Instante em que a sessao deixa de valer (inatividade ou teto). */
export function limiteDaSessao(
  sessao: Pick<DadosSessao, "createdAt" | "expiresAt">,
): Date {
  return new Date(limiteMs(sessao));
}

/** No instante exato do limite (borda) a sessao ja esta vencida. */
export function sessaoVencida(sessao: DadosSessao, agora: Date): boolean {
  return agora.getTime() >= limiteMs(sessao);
}

export function sessaoValida(sessao: DadosSessao, agora: Date): boolean {
  return sessao.revokedAt === null && !sessaoVencida(sessao, agora);
}

export function restanteMs(sessao: DadosSessao, agora: Date): number {
  return Math.max(0, limiteMs(sessao) - agora.getTime());
}

/**
 * Novo prazo se a atividade de agora deve renovar a sessao; null quando nao
 * ha o que gravar (renovada ha menos de 1 min ou ja no teto).
 */
export function novoPrazoPorAtividade(
  sessao: Pick<DadosSessao, "createdAt" | "expiresAt">,
  agora: Date,
): Date | null {
  const candidato = Math.min(
    fimDaSessao(agora).getTime(),
    tetoDaSessao(sessao.createdAt).getTime(),
  );
  const ganho = candidato - sessao.expiresAt.getTime();
  return ganho >= RENOVACAO_MIN_INTERVALO_MS ? new Date(candidato) : null;
}

/** Le o cookie auxiliar; valor adulterado ou ilegivel vira null (ignorado). */
export function lerMarcadorFim(valor: string | undefined | null): number | null {
  if (!valor || !/^\d{10,14}$/.test(valor)) return null;
  const numero = Number(valor);
  return Number.isSafeInteger(numero) ? numero : null;
}

/** 1830000 -> "30:30". */
export function formatarContador(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutos = Math.floor(total / 60);
  const segundos = total % 60;
  return `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;
}

/** /login?motivo=expirada&next=<caminho>. O destino e validado no login. */
export function caminhoLoginExpirado(destino?: string | null): string {
  const params = new URLSearchParams({ motivo: MOTIVO_SESSAO_EXPIRADA });
  if (destino) params.set("next", destino);
  return `/login?${params.toString()}`;
}
