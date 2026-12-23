import { compare, hash } from "@node-rs/bcrypt";

// bcrypt nativo (Rust, fora do fluxo principal do Node). Le os hashes $2a/$2b que ja
// existem no banco (gerados pelo bcryptjs), entao ninguem precisa trocar de senha.
// Medido em load/bench-hash.mjs: o bcryptjs em JS puro travava o app inteiro a cada login.
const SALT_ROUNDS = 12;

// Limita quantas verificacoes rodam ao mesmo tempo: uma rajada de logins fica em fila
// curta em vez de ocupar todos os nucleos e atrasar o restante do sistema.
const MAX_SIMULTANEAS = Number(process.env.PASSWORD_MAX_CONCURRENCY ?? 4);
let emAndamento = 0;
const fila: Array<() => void> = [];

async function comLimite<T>(tarefa: () => Promise<T>): Promise<T> {
  if (emAndamento >= MAX_SIMULTANEAS) {
    await new Promise<void>((liberar) => fila.push(liberar));
  }
  emAndamento += 1;
  try {
    return await tarefa();
  } finally {
    emAndamento -= 1;
    fila.shift()?.();
  }
}

export async function hashPassword(password: string): Promise<string> {
  return comLimite(() => hash(password, { cost: SALT_ROUNDS }));
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return comLimite(() => compare(password, passwordHash));
}
