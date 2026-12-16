import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  anoBahia,
  diaBahia,
  formatarData,
  formatarDataHora,
  formatarDataHoraSegundos,
  lerCampoBahia,
  paraCampoDataHora,
} from "./datas";

// Producao roda em UTC: os testes fixam o processo em UTC para que nada passe
// por coincidencia com o fuso da maquina de quem roda.
const tzOriginal = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "UTC";
});
afterAll(() => {
  process.env.TZ = tzOriginal;
});

describe("datas no fuso da Bahia", () => {
  it("RNF-F2: instante em UTC aparece no horario de Salvador", () => {
    const instante = new Date("2026-12-16T09:17:50Z");
    expect(formatarDataHora(instante)).toBe("16/12/2026, 06:17");
    expect(formatarDataHoraSegundos(instante)).toBe("16/12/2026, 06:17:50");
  });

  it("RNF-F2: perto da meia-noite o dia e o da Bahia", () => {
    expect(formatarData(new Date("2026-12-17T01:00:00Z"))).toBe("16/12/2026");
  });

  it("RNF-F3: 08:00 digitado grava 11:00Z e volta 08:00", () => {
    const data = lerCampoBahia("2026-12-16T08:00")!;
    expect(data.toISOString()).toBe("2026-12-16T11:00:00.000Z");
    expect(paraCampoDataHora(data)).toBe("2026-12-16T08:00");
  });

  it("RNF-F3: meia-noite sai como 00, nunca 24", () => {
    expect(paraCampoDataHora(new Date("2026-12-16T03:00:00Z"))).toBe(
      "2026-12-16T00:00",
    );
  });

  it("RNF-F3: campo so de data vira meia-noite da Bahia, no mesmo dia", () => {
    const data = lerCampoBahia("2026-12-16")!;
    expect(data.toISOString()).toBe("2026-12-16T03:00:00.000Z");
    expect(formatarData(data)).toBe("16/12/2026");
    expect(paraCampoDataHora(data)).toBe("2026-12-16T00:00");
  });

  it("RNF-F3: recusa data que nao existe ou texto solto", () => {
    for (const valor of ["", "abc", "2026-02-30", "2026-13-01", "2026-12-16T25:00"]) {
      expect(lerCampoBahia(valor), valor).toBeNull();
    }
  });

  it("RNF-F1: 31/12 as 23h na Bahia ainda e o ano corrente", () => {
    const virada = new Date("2027-01-01T02:00:00Z");
    expect(anoBahia(virada)).toBe(2026);
    expect(diaBahia(virada)).toBe("2026-12-31");
    expect(anoBahia(new Date("2027-01-01T03:00:00Z"))).toBe(2027);
  });
});

// Impede que uma tela nova volte a formatar ou calcular o ano no fuso do
// servidor.
describe("guarda de fuso", () => {
  const raiz = join(__dirname, "..");

  function arquivos(pasta: string): string[] {
    return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
      const caminho = join(pasta, item.name);
      if (item.isDirectory()) return item.name === "tests" ? [] : arquivos(caminho);
      return /\.tsx?$/.test(item.name) && !/\.test\.tsx?$/.test(item.name)
        ? [caminho]
        : [];
    });
  }

  it("RNF-F2: nenhum arquivo formata data sem declarar o fuso", () => {
    const suspeitos = arquivos(raiz).filter((caminho) => {
      const texto = readFileSync(caminho, "utf8");
      if (/toLocale(Date|Time)String\(/.test(texto)) return true;
      // toLocaleString de data: "pt-BR" sem declarar o fuso logo em seguida.
      const locais = texto.split(/\.toLocaleString\(/).slice(1);
      if (locais.some((uso) => !uso.slice(0, 120).includes("timeZone"))) return true;
      // Ano no fuso do servidor, e campo datetime-local montado em UTC.
      if (/\.getFullYear\(/.test(texto)) return true;
      if (/toISOString\(\)\s*\.slice\(0,\s*16\)/.test(texto)) return true;
      if (/dataHora\.toISOString|dataOcorrencia\s*\.toISOString/.test(texto)) return true;
      const usos = texto.split("new Intl.DateTimeFormat(").slice(1);
      return usos.some((uso) => !uso.slice(0, 200).includes("timeZone"));
    });
    expect(suspeitos).toEqual([]);
  });
});
