import { describe, expect, it } from "vitest";

import { conflitaComAlunos } from "./conflito-interesse";

describe("conflitaComAlunos", () => {
  it("sem filhos cadastrados nunca ha conflito", () => {
    expect(conflitaComAlunos([], ["a", "b"])).toBe(false);
  });
  it("conflita quando algum aluno do processo e filho", () => {
    expect(conflitaComAlunos(["filho"], ["x", "filho"])).toBe(true);
  });
  it("nao conflita com outros alunos", () => {
    expect(conflitaComAlunos(["filho"], ["x", "y"])).toBe(false);
  });
  it("lista vazia de alunos nao conflita", () => {
    expect(conflitaComAlunos(["filho"], [])).toBe(false);
  });
});
