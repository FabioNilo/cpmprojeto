// Nucleo do armazenamento de anexos (sem "server-only", para scripts e testes
// de integracao tambem usarem). O app importa por ./storage.
//
// Dois drivers, escolhidos por STORAGE_DRIVER (r2 | disk). Sem a variavel:
// R2 se as credenciais R2_* existirem, disco caso contrario.
//  - "r2": Cloudflare R2 (producao). Bucket privado; o navegador so recebe URL
//    assinada de curta duracao.
//  - "disk": pasta local STORAGE_DIR (dev/testes), servida pela rota
//    /api/arquivos-locais com link assinado por HMAC que expira igual ao do R2.
//
// Substitui o Supabase Storage (projeto removido em 11/2026).
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export class StorageNaoConfigurado extends Error {
  constructor() {
    super(
      "Armazenamento de anexos nao configurado: defina R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY e R2_BUCKET (ou STORAGE_DRIVER=disk em desenvolvimento).",
    );
    this.name = "StorageNaoConfigurado";
  }
}

type Driver = "r2" | "disk";

function temCredenciaisR2(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET,
  );
}

export function driverStorage(): Driver | null {
  const d = process.env.STORAGE_DRIVER;
  if (d === "r2") return temCredenciaisR2() ? "r2" : null;
  if (d === "disk") return "disk";
  if (temCredenciaisR2()) return "r2";
  // Sem configuracao explicita: disco so fora de producao.
  return process.env.NODE_ENV === "production" ? null : "disk";
}

export function storageConfigurado(): boolean {
  return driverStorage() !== null;
}

// ---------- R2 ----------
let client: S3Client | null = null;
function r2(): S3Client {
  if (!client) {
    // Aceita o Account ID puro ou o endereco completo que o painel mostra.
    const accountId = process.env.R2_ACCOUNT_ID?.match(/[0-9a-f]{32}/i)?.[0];
    if (
      !accountId ||
      !process.env.R2_ACCESS_KEY_ID ||
      !process.env.R2_SECRET_ACCESS_KEY
    ) {
      throw new StorageNaoConfigurado();
    }
    client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
  }
  return client;
}
const bucket = () => process.env.R2_BUCKET as string;
// Pasta opcional dentro do bucket (ex.: "cpm/") quando o bucket e
// compartilhado. A chave gravada no banco (storagePath) nao muda.
export function chaveR2(chave: string): string {
  const prefixo = (process.env.R2_PREFIX ?? "").trim().replace(/^\/+|\/+$/g, "");
  return prefixo ? `${prefixo}/${chave}` : chave;
}

// ---------- disco ----------
const raiz = () =>
  path.resolve(process.env.STORAGE_DIR || "./.data/anexos");

export function caminhoNoDisco(chave: string): string {
  const full = path.resolve(raiz(), chave);
  if (!full.startsWith(raiz() + path.sep)) {
    throw new Error("Chave de arquivo invalida.");
  }
  return full;
}

// Segredo dos links locais: STORAGE_LOCAL_SECRET ou um aleatorio por processo
// (em dev basta: os links valem 2 minutos).
let segredoProcesso: string | null = null;
function segredo(): string {
  if (process.env.STORAGE_LOCAL_SECRET) return process.env.STORAGE_LOCAL_SECRET;
  segredoProcesso ??= randomBytes(32).toString("hex");
  return segredoProcesso;
}
const assinar = (payload: string) =>
  createHmac("sha256", segredo()).update(`anexo-local:${payload}`).digest("base64url");

export function linkLocal(
  chave: string,
  contentType: string,
  expiraSegundos: number,
  agora = Date.now(),
): string {
  const e = String(Math.floor(agora / 1000) + expiraSegundos);
  const k = Buffer.from(chave).toString("base64url");
  const t = Buffer.from(contentType).toString("base64url");
  const s = assinar(`${k}.${t}.${e}`);
  return `/api/arquivos-locais?k=${k}&t=${t}&e=${e}&s=${s}`;
}

/** Confere o link local; devolve chave e tipo ou null se adulterado/vencido. */
export function verificarLinkLocal(
  q: URLSearchParams,
  agora = Date.now(),
): { chave: string; contentType: string } | null {
  const k = q.get("k");
  const t = q.get("t");
  const e = q.get("e");
  const s = q.get("s");
  if (!k || !t || !e || !s) return null;
  if (Number(e) * 1000 < agora) return null;
  const esperado = Buffer.from(assinar(`${k}.${t}.${e}`));
  const recebido = Buffer.from(s);
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) {
    return null;
  }
  return {
    chave: Buffer.from(k, "base64url").toString(),
    contentType: Buffer.from(t, "base64url").toString(),
  };
}

export async function lerDoDisco(chave: string): Promise<Buffer> {
  return readFile(caminhoNoDisco(chave));
}

// ---------- API publica (mesma do antigo supabase-storage) ----------

function exigirDriver(): Driver {
  const d = driverStorage();
  if (!d) throw new StorageNaoConfigurado();
  return d;
}

export async function uploadObjeto(
  chave: string,
  data: ArrayBuffer,
  contentType: string,
): Promise<void> {
  if (exigirDriver() === "disk") {
    const destino = caminhoNoDisco(chave);
    await mkdir(path.dirname(destino), { recursive: true });
    await writeFile(destino, new Uint8Array(data));
    return;
  }
  await r2().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: chaveR2(chave),
      Body: new Uint8Array(data),
      ContentType: contentType,
    }),
  );
}

export async function urlAssinada(
  chave: string,
  expiraSegundos = 120,
  opcoes: { contentType?: string; nomeArquivo?: string } = {},
): Promise<string> {
  const contentType = opcoes.contentType ?? "application/octet-stream";
  if (exigirDriver() === "disk") {
    return linkLocal(chave, contentType, expiraSegundos);
  }
  const disposicao = opcoes.nomeArquivo
    ? `inline; filename*=UTF-8''${encodeURIComponent(opcoes.nomeArquivo)}`
    : undefined;
  return getSignedUrl(
    r2(),
    new GetObjectCommand({
      Bucket: bucket(),
      Key: chaveR2(chave),
      ResponseContentType: opcoes.contentType,
      ResponseContentDisposition: disposicao,
    }),
    { expiresIn: expiraSegundos },
  );
}

export async function removerObjeto(chave: string): Promise<void> {
  if (exigirDriver() === "disk") {
    await rm(caminhoNoDisco(chave), { force: true });
    return;
  }
  await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: chaveR2(chave) }));
}
