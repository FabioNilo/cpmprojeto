"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  AVISO_RESTANTE_MS,
  formatarContador,
  MENSAGEM_SESSAO_EXPIRADA,
} from "../services/sessao-regras";

type Props = {
  // Fim da sessao (ISO) e hora do servidor (ISO) no momento do render.
  fimEm: string;
  agoraServidor: string;
};

type RespostaSessao = { ativa: boolean; expiraEm?: number; agora?: number };

// Contador "sessao expira em mm:ss" (30 min sem atividade), aviso aos 5 min e,
// ao zerar, um dialogo modal. Mexer na tela (digitar, clicar, rolar) avisa o
// servidor e renova o prazo. O dialogo trava a tela SEM recarregar a pagina: o que a pessoa
// digitou num formulario longo continua la, e ela entra de novo numa nova
// aba e volta. A seguranca real e do servidor; isto e so aviso.
export function RelogioSessao({ fimEm, agoraServidor }: Props) {
  // Diferenca entre o relogio do servidor e o do aparelho.
  const [fim, setFim] = useState<number | null>(null);
  const [restante, setRestante] = useState<number | null>(null);
  const [avisoFechado, setAvisoFechado] = useState(false);
  const [tentouRetomar, setTentouRetomar] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const deslocamento = Date.now() - new Date(agoraServidor).getTime();
    setFim(new Date(fimEm).getTime() + deslocamento);
  }, [fimEm, agoraServidor]);

  useEffect(() => {
    if (fim === null) return;
    const atualizar = () => setRestante(Math.max(0, fim - Date.now()));
    atualizar();
    const id = setInterval(atualizar, 1000);
    return () => clearInterval(id);
  }, [fim]);

  const expirou = restante !== null && restante <= 0;
  const emAviso = restante !== null && restante > 0 && restante <= AVISO_RESTANTE_MS;

  const retomar = useCallback(async (): Promise<boolean> => {
    try {
      const resposta = await fetch("/api/sessao", { cache: "no-store" });
      const dados = (await resposta.json()) as RespostaSessao;
      if (dados.ativa && dados.expiraEm && dados.agora) {
        setFim(dados.expiraEm + (Date.now() - dados.agora));
        setAvisoFechado(false);
        setTentouRetomar(false);
        return true;
      }
    } catch {
      // Sem rede ou resposta que nao e JSON: segue como expirada.
    }
    return false;
  }, []);

  // Atividade na tela renova a sessao (no maximo 1 aviso por minuto). Nao
  // renova depois de expirada: ai a pessoa precisa entrar de novo.
  const ultimoAviso = useRef(0);
  const fimRef = useRef<number | null>(null);
  useEffect(() => {
    fimRef.current = fim;
  }, [fim]);
  useEffect(() => {
    const avisar = () => {
      const agora = Date.now();
      if (fimRef.current === null || agora >= fimRef.current) return;
      if (agora - ultimoAviso.current < 60_000) return;
      ultimoAviso.current = agora;
      fetch("/api/sessao", { method: "POST", cache: "no-store" })
        .then((r) => r.json() as Promise<RespostaSessao>)
        .then((dados) => {
          if (dados.ativa && dados.expiraEm && dados.agora) {
            setFim(dados.expiraEm + (Date.now() - dados.agora));
          }
        })
        .catch(() => undefined);
    };
    const eventos = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const e of eventos) window.addEventListener(e, avisar, { passive: true });
    return () => {
      for (const e of eventos) window.removeEventListener(e, avisar);
    };
  }, []);

  // Controla o dialogo e, enquanto expirada, detecta o novo login (outra aba).
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (expirou && !el.open) el.showModal();
    if (!expirou && el.open) el.close();
    if (!expirou) return;
    const id = setInterval(() => void retomar(), 5000);
    return () => clearInterval(id);
  }, [expirou, retomar]);

  return (
    <>
      <span
        aria-label={
          restante === null
            ? "Tempo de sessão"
            : `Sessão expira em ${formatarContador(restante)}`
        }
        className={`inline-flex h-7 items-center whitespace-nowrap rounded-full px-2 text-[11px] font-semibold tabular-nums ${
          emAviso || expirou
            ? "bg-amber-400 text-amber-950"
            : "bg-white/10 text-slate-200"
        }`}
        title="A sessão expira após 30 minutos sem uso"
      >
        <span className="hidden sm:inline">sessão expira em&nbsp;</span>
        <span className="sm:hidden">expira&nbsp;</span>
        {restante === null ? "--:--" : formatarContador(restante)}
      </span>

      {emAviso && !avisoFechado ? (
        <div
          className="fixed inset-x-3 top-16 z-50 mx-auto max-w-md rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 shadow-lg"
          role="status"
        >
          <p className="font-semibold">
            Sua sessão expira em {formatarContador(restante)}.
          </p>
          <p className="mt-1 text-amber-900">
            Termine e envie o que estiver preenchendo. Depois disso será
            preciso entrar novamente.
          </p>
          <button
            className="mt-2 h-9 rounded-md border border-amber-400 bg-white px-3 text-xs font-semibold"
            onClick={() => setAvisoFechado(true)}
            type="button"
          >
            Entendi
          </button>
        </div>
      ) : null}

      <dialog
        aria-label="Sessão expirada"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg p-0 shadow-xl backdrop:bg-black/60"
        onCancel={(evento) => evento.preventDefault()}
        ref={dialogo}
      >
        <div className="space-y-3 p-5">
          <h2 className="text-base font-semibold text-slate-950">
            {MENSAGEM_SESSAO_EXPIRADA}
          </h2>
          <p className="text-sm leading-6 text-slate-600">
            Se você estava preenchendo algo, não feche esta página: entre de
            novo em outra aba e volte aqui para enviar. O que você digitou
            continua na tela.
          </p>
          {tentouRetomar ? (
            <p className="text-sm text-red-700" role="alert">
              Ainda não encontramos um novo login. Entre na outra aba e tente
              de novo.
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <a
              className="inline-flex h-10 items-center justify-center rounded-md bg-navy-900 px-4 text-sm font-semibold text-white hover:bg-navy-800"
              href="/login?motivo=expirada"
              rel="noreferrer"
              target="_blank"
            >
              Entrar em nova aba
            </a>
            <button
              className="inline-flex h-10 items-center justify-center rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              onClick={async () => setTentouRetomar(!(await retomar()))}
              type="button"
            >
              Já entrei, continuar
            </button>
            <a
              className="inline-flex h-10 items-center justify-center rounded-md px-4 text-sm font-medium text-slate-600 underline"
              href="/login?motivo=expirada"
            >
              Ir ao login
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
