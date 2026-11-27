import { describe, expect, it } from "vitest";

import { destinoAposLogin } from "./destino-login";

describe("destinoAposLogin", () => {
  it("aceita caminho interno", () => {
    expect(destinoAposLogin("/meus-filhos/abc")).toBe("/meus-filhos/abc");
    expect(destinoAposLogin("/disciplina/ocorrencias?x=1")).toBe(
      "/disciplina/ocorrencias?x=1",
    );
  });
  it("recusa externo, protocolo relativo, barra invertida e vazio", () => {
    for (const ruim of [
      "https://mal.com",
      "//mal.com",
      "/\\mal.com",
      "/a\\b",
      "",
      "meus-filhos",
      "/login?next=/x",
      "/api/saude",
      "/ok\nSet-Cookie:x",
      null,
      undefined,
      42,
    ]) {
      expect(destinoAposLogin(ruim)).toBe("/dashboard");
    }
  });
});
