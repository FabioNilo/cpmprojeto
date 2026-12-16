import { describe, expect, it } from "vitest";

import { temFiltroAtivo } from "./filtros-ativos";

describe("filtros de auditoria recolhidos no celular (item 5)", () => {
  it("so a pagina nao conta como filtro", () => {
    expect(temFiltroAtivo({ pagina: 3 })).toBe(false);
  });

  it.each(["acao", "entidade", "usuarioId", "de", "ate"] as const)(
    "abre quando ha filtro de %s",
    (campo) => {
      expect(temFiltroAtivo({ pagina: 1, [campo]: "x" })).toBe(true);
    },
  );
});
