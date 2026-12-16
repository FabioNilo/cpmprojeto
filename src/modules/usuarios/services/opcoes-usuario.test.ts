import { describe, expect, it } from "vitest";

import { opcoesDeUsuario } from "./opcoes-usuario";

describe("filtro de auditoria por nome de usuario (item 5)", () => {
  it("comeca em Todos e diferencia homonimos", () => {
    const opcoes = opcoesDeUsuario([
      { id: "aaaaaaaa-1", nome: "Ana" },
      { id: "bbbbbbbb-2", nome: "Ana" },
      { id: "cccccccc-3", nome: "Bia" },
    ]);

    expect(opcoes.map((o) => o.label)).toEqual([
      "Todos",
      "Ana (aaaaaaaa)",
      "Ana (bbbbbbbb)",
      "Bia",
    ]);
  });

  it("mantem selecionado um id que nao esta na lista", () => {
    const opcoes = opcoesDeUsuario([], "dddddddd-4");

    expect(opcoes.at(-1)?.value).toBe("dddddddd-4");
  });
});
