import { describe, expect, it } from "vitest";

import {
  modeloDecisao,
  modeloElogio,
  modeloPortariaAfastamento,
  modeloTermoCiencia,
  TITULO_DOCUMENTO,
} from "./modelos-documento";

const UNIDADE = "Colégio da Polícia Militar - Rômulo Galvão";

describe("modelos-documento", () => {
  it("decisao mostra sancao, atenuantes/agravantes e fundamentacao", () => {
    const spec = modeloDecisao({
      unidade: UNIDADE,
      numero: "CPM-BA-RG-DEC/2026/0002",
      aluno: "Aluno Um",
      resultado: "PROCEDENTE",
      naturezaApurada: "MEDIA",
      enquadramentos: [
        { transgressao: "M01", natureza: "MEDIA", descricao: "Desrespeito" },
      ],
      atenuantes: ["Primeira falta"],
      agravantes: [],
      sancao: "REPREENSAO",
      dias: null,
      fundamentacao: "Conduta incompatível com o regime escolar.",
      autoridade: "Cap. Beltrano",
      perfilAutoridade: "CHEFE_CORPO_ALUNOS",
    });
    expect(spec.campos.find((c) => c.rotulo === "Sanção")?.valor).toContain(
      "REPREENSAO",
    );
    expect(spec.campos.find((c) => c.rotulo === "Atenuantes")?.valor).toContain(
      "Primeira falta",
    );
    expect(spec.paragrafos.join(" ")).toContain("15 (quinze) dias");
  });

  it("portaria de afastamento deixa claro que nao e sancao", () => {
    const spec = modeloPortariaAfastamento({
      unidade: UNIDADE,
      aluno: "Aluno Um",
      justificativa: "Risco a ordem.",
      inicioEm: "2026-03-10",
      fimPrevisto: "2026-03-15",
      dias: 5,
      determinadoPor: "Cel. Diretor",
    });
    expect(spec.paragrafos.join(" ")).toContain("NÃO constitui sanção");
    expect(spec.paragrafos.join(" ")).toContain("não haverá perda de pontuação");
    expect(spec.paragrafos.join(" ")).toContain("faltas do período não serão computadas");
    expect(spec.assinaturas.map((a) => a.cargo)).toContain("Ciência");
  });

  it("portaria mostra a prorrogacao quando houve", () => {
    const spec = modeloPortariaAfastamento({
      unidade: UNIDADE,
      aluno: "Aluno Um",
      justificativa: "Risco a ordem.",
      inicioEm: "2026-03-10",
      fimPrevisto: "2026-03-16",
      fimProrrogado: "2026-03-23",
      dias: 5,
      determinadoPor: "Cel. Diretor",
    });
    expect(spec.campos.map((c) => c.rotulo)).toContain("Prorrogação");
  });

  it("termo de ciencia distingue ocorrencia de decisao", () => {
    const dec = modeloTermoCiencia({
      unidade: UNIDADE,
      aluno: "Aluno Um",
      sobre: "DECISAO",
      meio: "PORTAL",
      dataCiencia: "2026-03-11T10:00:00Z",
      confirmadaPor: "Sgt. Cicrano",
    });
    expect(dec.paragrafos.join(" ")).toContain("do resultado (solução/decisão)");
  });

  it("elogio: um numero, um aluno, mesmo padrao da comunicacao", () => {
    const spec = modeloElogio({
      unidade: UNIDADE,
      numero: "CPM-BA-RG-ELG/2026/0001",
      aluno: "Aluno Um",
      matricula: "123",
      tipoElogio: "Destaque acadêmico",
      valorPontos: 0.5,
      descricao: "Iniciativa em ajudar colegas na atividade de grupo.",
      concedidoEm: "2026-03-10",
      registradoPor: "Fábio Nilo Soares",
      registradoPorPosto: "Cap PM",
    });
    expect(spec.numero).toBe("CPM-BA-RG-ELG/2026/0001");
    expect(spec.titulo).toBe(TITULO_DOCUMENTO.ELOGIO);
    expect(spec.campos.find((c) => c.rotulo === "Pontos")?.valor).toBe(
      "+0.50",
    );
    expect(
      spec.assinaturas.find((a) => a.cargo === "Registrado por")?.nome,
    ).toBe("Cap PM Fábio Nilo Soares");
    expect(spec.paragrafos.join(" ")).toContain(
      "Iniciativa em ajudar colegas",
    );
  });
});
