import { describe, expect, it } from "vitest";

import { recortarNoLimite, temFiltroDeSelecao } from "./selecao-alunos";

describe("busca de alunos para selecao (item 2)", () => {
  it("sem turma, sala ou nome nao ha filtro (espacos nao contam)", () => {
    expect(temFiltroDeSelecao({})).toBe(false);
    expect(temFiltroDeSelecao({ serie: "", sala: "", termo: "   " })).toBe(false);
    expect(temFiltroDeSelecao({ serie: "9º FUN" })).toBe(true);
    expect(temFiltroDeSelecao({ sala: "A" })).toBe(true);
    expect(temFiltroDeSelecao({ termo: "ana" })).toBe(true);
  });

  it("avisa o corte so quando ha mais que 80", () => {
    const lista = (n: number) => Array.from({ length: n }, (_, i) => i);

    expect(recortarNoLimite(lista(80))).toMatchObject({ cortado: false });
    const cortada = recortarNoLimite(lista(81));
    expect(cortada.cortado).toBe(true);
    expect(cortada.alunos).toHaveLength(80);
  });
});
