// Mede quantos logins por segundo cada algoritmo de senha sustenta nesta maquina.
// Uso: node load/bench-hash.mjs   (somente CPU local, nao toca em banco nem em producao)
import bcryptjs from "bcryptjs";
import { scrypt, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import os from "node:os";

const scryptAsync = promisify(scrypt);
const N = 20;
const SENHA = "Senha@Teste123";

async function medir(nome, fn, paralelo = 1) {
  await fn(); // aquecimento
  const t0 = performance.now();
  for (let i = 0; i < N; i += paralelo) {
    await Promise.all(Array.from({ length: Math.min(paralelo, N - i) }, fn));
  }
  const ms = performance.now() - t0;
  console.log(
    `${nome.padEnd(34)} paralelo=${String(paralelo).padEnd(2)} ${(ms / N).toFixed(0).padStart(5)} ms/login  ${(N / (ms / 1000)).toFixed(1).padStart(6)} logins/s`,
  );
}

console.log(`CPUs: ${os.cpus().length}  Node ${process.version}\n`);
for (const custo of [10, 12]) {
  const h = bcryptjs.hashSync(SENHA, custo);
  for (const p of [1, 4]) await medir(`bcryptjs custo ${custo} (JS puro)`, () => bcryptjs.compare(SENHA, h), p);
}
const sal = randomBytes(16);
for (const p of [1, 4]) {
  await medir("scrypt nativo N=16384 (threadpool)", () => scryptAsync(SENHA, sal, 64, { N: 16384, r: 8, p: 1 }), p);
}
try {
  const nb = await import("@node-rs/bcrypt");
  for (const custo of [10, 12]) {
    const h = await nb.hash(SENHA, { cost: custo });
    for (const p of [1, 4]) await medir(`@node-rs/bcrypt custo ${custo} (nativo)`, () => nb.compare(SENHA, h), p);
  }
} catch (e) { console.log(String(e).slice(0,200));
  console.log("\n(@node-rs/bcrypt nao instalado: npm i --no-save @node-rs/bcrypt para comparar)");
}
