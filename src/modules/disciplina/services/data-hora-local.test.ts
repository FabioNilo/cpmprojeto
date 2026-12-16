import { describe, expect, it } from "vitest";

import { agoraParaDatetimeLocal } from "./data-hora-local";

describe("data e hora do fato pre-preenchida (celular, item 3)", () => {
  it("usa o relogio de America/Bahia (UTC-3), no formato do datetime-local", () => {
    expect(agoraParaDatetimeLocal(new Date("2026-12-16T17:05:59Z"))).toBe(
      "2026-12-16T14:05",
    );
  });

  it("volta o dia e o ano quando em UTC ja virou", () => {
    expect(agoraParaDatetimeLocal(new Date("2027-01-01T02:30:00Z"))).toBe(
      "2026-12-31T23:30",
    );
  });

  it("meia-noite sai como 00, nunca 24", () => {
    expect(agoraParaDatetimeLocal(new Date("2026-12-16T03:00:00Z"))).toBe(
      "2026-12-16T00:00",
    );
  });
});
