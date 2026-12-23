import { describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "./password";

describe("password security", () => {
  it("hashes and verifies a valid password", async () => {
    const hash = await hashPassword("Admin@12345");

    await expect(verifyPassword("Admin@12345", hash)).resolves.toBe(true);
    await expect(verifyPassword("wrong-password", hash)).resolves.toBe(false);
  });
});

describe("compatibilidade com hashes antigos (bcryptjs)", () => {
  it("verifica hash $2a gerado pelo bcryptjs e rejeita senha errada", async () => {
    const { default: bcryptjs } = await import("bcryptjs");
    const antigo = bcryptjs.hashSync("Admin@12345", 12);

    await expect(verifyPassword("Admin@12345", antigo)).resolves.toBe(true);
    await expect(verifyPassword("errada", antigo)).resolves.toBe(false);
  });

  it("hash novo tambem e lido pelo bcryptjs (volta para a versao antiga e segura)", async () => {
    const { default: bcryptjs } = await import("bcryptjs");
    const novo = await hashPassword("Admin@12345");

    expect(bcryptjs.compareSync("Admin@12345", novo)).toBe(true);
  });
});
