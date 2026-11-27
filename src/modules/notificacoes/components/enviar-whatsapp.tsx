"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { registrarEnvioWhatsappAction } from "../actions/whatsapp-actions";

export type DestinatarioWhatsapp = {
  responsavelId: string;
  nome: string;
  parentesco: string | null;
  principal: boolean;
  // null = sem telefone valido para WhatsApp.
  telefoneExibicao: string | null;
  mensagemPadrao: string;
};

type Props = {
  ocorrenciaAlunoId: string;
  destinatarios: DestinatarioWhatsapp[];
};

export function EnviarWhatsapp({ ocorrenciaAlunoId, destinatarios }: Props) {
  const router = useRouter();
  const validos = destinatarios.filter((d) => d.telefoneExibicao);
  const inicial = validos.find((d) => d.principal) ?? validos[0] ?? null;
  const [responsavelId, setResponsavelId] = useState(inicial?.responsavelId ?? "");
  const [mensagem, setMensagem] = useState(inicial?.mensagemPadrao ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  if (destinatarios.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        O aluno não tem responsável cadastrado.
      </p>
    );
  }

  function trocarDestinatario(id: string) {
    setResponsavelId(id);
    const d = destinatarios.find((x) => x.responsavelId === id);
    if (d) setMensagem(d.mensagemPadrao);
    setErro(null);
    setAviso(null);
  }

  function enviar() {
    setErro(null);
    setAviso(null);
    // Abre a aba ja no clique: abrir depois do await e barrado pelo
    // bloqueador de pop-up do navegador.
    const aba = window.open("", "_blank");
    startTransition(async () => {
      const r = await registrarEnvioWhatsappAction({
        ocorrenciaAlunoId,
        responsavelId,
        mensagem,
      });
      if (!r.ok) {
        aba?.close();
        setErro(r.erro);
        return;
      }
      if (aba) {
        aba.opener = null;
        aba.location.href = r.url;
      } else {
        window.location.href = r.url;
      }
      setAviso(
        "Envio registrado. Confira no WhatsApp e toque em enviar — o sistema registra a abertura do link, não a entrega.",
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">
          Para quem
        </legend>
        {destinatarios.map((d) => (
          <label
            key={d.responsavelId}
            className={`flex items-start gap-2 rounded-md border p-2 text-sm ${
              d.telefoneExibicao
                ? "border-slate-200"
                : "border-slate-100 bg-slate-50 text-slate-400"
            }`}
          >
            <input
              checked={responsavelId === d.responsavelId}
              className="mt-0.5 h-4 w-4"
              disabled={!d.telefoneExibicao}
              name={`destinatario-${ocorrenciaAlunoId}`}
              onChange={() => trocarDestinatario(d.responsavelId)}
              type="radio"
            />
            <span>
              {d.nome}
              {d.parentesco ? ` (${d.parentesco})` : ""}
              {d.principal ? " · principal" : ""}
              <span className="block text-xs">
                {d.telefoneExibicao ?? "telefone inválido ou ausente — corrija o cadastro"}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {validos.length > 0 ? (
        <>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Mensagem (pode ajustar antes de abrir)
            </span>
            <textarea
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20"
              maxLength={3000}
              onChange={(e) => setMensagem(e.target.value)}
              rows={8}
              value={mensagem}
            />
          </label>
          <button
            className="inline-flex h-10 items-center rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:bg-slate-400"
            disabled={pendente || !responsavelId || mensagem.trim().length === 0}
            onClick={enviar}
            type="button"
          >
            {pendente ? "Abrindo..." : "Abrir no WhatsApp"}
          </button>
        </>
      ) : null}

      {erro ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {erro}
        </p>
      ) : null}
      {aviso ? (
        <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {aviso}
        </p>
      ) : null}
    </div>
  );
}
