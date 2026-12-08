import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import {
  renderizarComunicacoes,
  type DadosComunicacao,
} from "./comunicacao-documento";

const base: DadosComunicacao = {
  unidade: "Colégio da Polícia Militar Rômulo Galvão",
  cidade: "Ilhéus",
  numeroProcesso: "CPM-BA-RG/2026/0007",
  dataOcorrencia: new Date("2026-12-01T13:00:00Z"),
  comunicante: "Fulano de Tal",
  comunicantePosto: "ST PM",
  aluno: "Aluno Fictício",
  descricao: "Saiu da sala sem permissão.",
};

async function paginas(dados: DadosComunicacao[]) {
  const doc = await PDFDocument.load(await renderizarComunicacoes(dados));
  return doc.getPages();
}

describe("comunicacao-documento", () => {
  it("uma folha A4 deitada por aluno", async () => {
    const p = await paginas([base, { ...base, aluno: "Outro Aluno" }]);
    expect(p).toHaveLength(2);
    expect(p[0].getWidth()).toBeGreaterThan(p[0].getHeight());
  });

  it("relato longo continua em outra folha", async () => {
    const descricao = "O aluno saiu da sala sem permissão. ".repeat(110);
    expect(await paginas([{ ...base, descricao }])).toHaveLength(2);
  });
});
