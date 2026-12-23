// Regra da sessao: tempo ABSOLUTO desde o login (decisao do Fabio), sem
// renovar por atividade. Funcoes puras, sem I/O, para poderem ser usadas no
// servidor, no middleware (edge) e testadas sem banco.

export const SESSAO_DURACAO_MS = 30 * 60 * 1000;
export const AVISO_RESTANTE_MS = 5 * 60 * 1000;

export const MOTIVO_SESSAO_EXPIRADA = "expirada";
export const MENSAGEM_SESSAO_EXPIRADA = "Sua sessão expirou. Entre novamente.";

// Cookie auxiliar (nao e segredo e nao autoriza nada): guarda o instante final
// da sessao para o middleware distinguir "expirou" de "nunca entrou" e barrar
// cedo, sem consultar o banco. A decisao valida e sempre a do banco.
export const MARCADOR_FIM_COOKIE = "cpm_sessao_fim";

export function fimDaSessao(criadaEm: Date): Date {
  return new Date(criadaEm.getTime() + SESSAO_DURACAO_MS);
}

type DadosSessao = {
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
};

/** No instante exato do fim (borda) a sessao ja esta vencida. */
export function sessaoVencida(sessao: DadosSessao, agora: Date): boolean {
  const limite = Math.min(
    fimDaSessao(sessao.createdAt).getTime(),
    sessao.expiresAt.getTime(),
  );
  return agora.getTime() >= limite;
}

export function sessaoValida(sessao: DadosSessao, agora: Date): boolean {
  return sessao.revokedAt === null && !sessaoVencida(sessao, agora);
}

export function restanteMs(sessao: DadosSessao, agora: Date): number {
  const limite = Math.min(
    fimDaSessao(sessao.createdAt).getTime(),
    sessao.expiresAt.getTime(),
  );
  return Math.max(0, limite - agora.getTime());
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
