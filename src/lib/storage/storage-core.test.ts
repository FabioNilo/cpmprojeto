import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  caminhoNoDisco,
  chaveR2,
  driverStorage,
  lerDoDisco,
  linkLocal,
  removerObjeto,
  uploadObjeto,
  urlAssinada,
  verificarLinkLocal,
} from "./storage-core";

const dir = mkdtempSync(path.join(tmpdir(), "cpm-storage-"));

beforeAll(() => {
  process.env.STORAGE_DRIVER = "disk";
  process.env.STORAGE_DIR = dir;
});
afterAll(() => {
  delete process.env.STORAGE_DRIVER;
  delete process.env.STORAGE_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function params(link: string) {
  return new URL(link, "http://x").searchParams;
}

describe("storage (driver disco)", () => {
  it("grava, gera link assinado, le e remove", async () => {
    expect(driverStorage()).toBe("disk");
    const dados = new TextEncoder().encode("conteudo de teste");
    await uploadObjeto("colegio/oc/arq.txt", dados.buffer as ArrayBuffer, "text/plain");

    const link = await urlAssinada("colegio/oc/arq.txt", 60, { contentType: "text/plain" });
    expect(link.startsWith("/api/arquivos-locais?")).toBe(true);
    const alvo = verificarLinkLocal(params(link));
    expect(alvo).toEqual({ chave: "colegio/oc/arq.txt", contentType: "text/plain" });
    expect((await lerDoDisco(alvo!.chave)).toString()).toBe("conteudo de teste");

    await removerObjeto("colegio/oc/arq.txt");
    await expect(lerDoDisco("colegio/oc/arq.txt")).rejects.toThrow();
  });

  it("recusa link adulterado ou vencido", () => {
    const agora = Date.now();
    const link = linkLocal("a/b.pdf", "application/pdf", 60, agora);
    const p = params(link);
    p.set("k", Buffer.from("a/outro.pdf").toString("base64url"));
    expect(verificarLinkLocal(p, agora)).toBeNull();
    expect(verificarLinkLocal(params(link), agora + 61_000)).toBeNull();
    expect(verificarLinkLocal(params(link), agora)).not.toBeNull();
  });

  it("nao deixa a chave sair da pasta", () => {
    expect(() => caminhoNoDisco("../../etc/passwd")).toThrow();
  });
});

describe("chaveR2", () => {
  it("aplica a pasta opcional do bucket compartilhado", () => {
    delete process.env.R2_PREFIX;
    expect(chaveR2("c/o/a.pdf")).toBe("c/o/a.pdf");
    process.env.R2_PREFIX = "/cpm/";
    expect(chaveR2("c/o/a.pdf")).toBe("cpm/c/o/a.pdf");
    delete process.env.R2_PREFIX;
  });
});
