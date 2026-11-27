import { describe, expect, it } from "vitest";

import {
  formatarTelefone,
  linkPortalProcesso,
  MODELO_WHATSAPP_PADRAO,
  montarMensagemWhatsapp,
  normalizarTelefoneWhatsapp,
  resumoPadrao,
  rotuloTipoOcorrencia,
  urlWhatsapp,
} from "./whatsapp-rules";

describe("normalizarTelefoneWhatsapp", () => {
  it("aceita os formatos cadastrados hoje", () => {
    expect(normalizarTelefoneWhatsapp("(73) 99876-5432")).toBe("5573998765432");
    expect(normalizarTelefoneWhatsapp("73998765432")).toBe("5573998765432");
    expect(normalizarTelefoneWhatsapp("7332345678")).toBe("557332345678");
  });
  it("aceita com 55, +55, 0055 e 0 de longa distancia", () => {
    expect(normalizarTelefoneWhatsapp("+55 73 99876-5432")).toBe("5573998765432");
    expect(normalizarTelefoneWhatsapp("005573998765432")).toBe("5573998765432");
    expect(normalizarTelefoneWhatsapp("073998765432")).toBe("5573998765432");
  });
  it("recusa vazio, curto, DDD invalido e celular sem 9", () => {
    expect(normalizarTelefoneWhatsapp(null)).toBeNull();
    expect(normalizarTelefoneWhatsapp("")).toBeNull();
    expect(normalizarTelefoneWhatsapp("99876-5432")).toBeNull();
    expect(normalizarTelefoneWhatsapp("(10) 99876-5432")).toBeNull();
    expect(normalizarTelefoneWhatsapp("73898765432")).toBeNull();
  });
});

describe("mensagem", () => {
  const dados = {
    responsavel: "Maria",
    aluno: "João",
    numero: "CPM-2026-0001",
    tipo: "disciplinar",
    data: "27/11/2026",
    resumo: "Uso de celular em sala.",
    link: "https://cpm.exemplo/meus-filhos/abc",
    colegio: "CPM Rômulo Galvão",
  };
  it("usa o modelo padrao quando o colegio nao tem modelo", () => {
    const m = montarMensagemWhatsapp(null, dados);
    expect(m).toContain("Olá, Maria.");
    expect(m).toContain("CPM-2026-0001");
    expect(m).toContain("https://cpm.exemplo/meus-filhos/abc");
    expect(m).not.toMatch(/\{\w+\}/);
  });
  it("troca campos do modelo proprio e preserva os desconhecidos", () => {
    expect(montarMensagemWhatsapp("Oi {responsavel}, {aluno} {x}", dados)).toBe(
      "Oi Maria, João {x}",
    );
  });
  it("modelo em branco cai no padrao", () => {
    expect(montarMensagemWhatsapp("   ", dados)).toBe(
      montarMensagemWhatsapp(MODELO_WHATSAPP_PADRAO, dados),
    );
  });
  it("resumo corta sem partir palavra", () => {
    const longo = "palavra ".repeat(100);
    const r = resumoPadrao(longo, 50);
    expect(r.length).toBeLessThanOrEqual(51);
    expect(r.endsWith("…")).toBe(true);
    expect(r).not.toContain("palavr…");
    expect(resumoPadrao("curto  demais\n")).toBe("curto demais");
  });
  it("url do wa.me codifica o texto", () => {
    expect(urlWhatsapp("5573998765432", "Olá & até\nlogo")).toBe(
      "https://wa.me/5573998765432?text=Ol%C3%A1%20%26%20at%C3%A9%0Alogo",
    );
  });
  it("link do portal e rotulos", () => {
    expect(linkPortalProcesso("https://a.b/", "p1")).toBe("https://a.b/meus-filhos/p1");
    expect(rotuloTipoOcorrencia("FALTA_ESCOLAR")).toBe("falta escolar");
    expect(formatarTelefone("5573998765432")).toBe("(73) 99876-5432");
    expect(formatarTelefone("557332345678")).toBe("(73) 3234-5678");
  });
});
