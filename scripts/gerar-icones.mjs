// Gera os icones do PWA a partir do brasao (PNG quadrado, fundo transparente).
// Uso: node scripts/gerar-icones.mjs [caminho-do-brasao.png]
// Usa o sharp, que ja vem instalado junto com o Next.
// Ao trocar a imagem, mude os nomes dos arquivos (ou acrescente ?v=2 no manifest
// e no layout): o celular guarda o icone antigo pelo endereco.
import { readFile, writeFile } from "node:fs/promises";

import sharp from "sharp";

const origem = process.argv[2] ?? "assets/brasao/brasao-master.png";
const destino = "public/icons";
const branco = { r: 255, g: 255, b: 255, alpha: 1 };
const transparente = { r: 0, g: 0, b: 0, alpha: 0 };

const redimensionar = (lado) =>
  sharp(origem).resize(lado, lado, { fit: "contain", background: transparente });

const salvar = (imagem, nome) =>
  imagem.png({ compressionLevel: 9, effort: 10 }).toFile(`${destino}/${nome}`);

// Brasao centralizado sobre fundo solido. `escala` e a fracao do lado ocupada.
async function comFundo(lado, escala, nome) {
  const miolo = await redimensionar(Math.round(lado * escala)).png().toBuffer();
  const imagem = sharp({
    create: { width: lado, height: lado, channels: 4, background: branco },
  }).composite([{ input: miolo, gravity: "center" }]);
  const pronta = await imagem.png().toBuffer();
  await salvar(sharp(pronta).removeAlpha(), nome);
}

// favicon.ico com entradas PNG de 16, 32 e 48 px.
async function favicon() {
  const lados = [16, 32, 48];
  const imagens = await Promise.all(
    lados.map((lado) => redimensionar(lado).png().toBuffer()),
  );
  const cabecalho = Buffer.alloc(6 + 16 * lados.length);
  cabecalho.writeUInt16LE(1, 2);
  cabecalho.writeUInt16LE(lados.length, 4);
  let posicao = cabecalho.length;
  lados.forEach((lado, i) => {
    const entrada = 6 + 16 * i;
    cabecalho.writeUInt8(lado, entrada);
    cabecalho.writeUInt8(lado, entrada + 1);
    cabecalho.writeUInt16LE(1, entrada + 4);
    cabecalho.writeUInt16LE(32, entrada + 6);
    cabecalho.writeUInt32LE(imagens[i].length, entrada + 8);
    cabecalho.writeUInt32LE(posicao, entrada + 12);
    posicao += imagens[i].length;
  });
  await writeFile("public/favicon.ico", Buffer.concat([cabecalho, ...imagens]));
}

await salvar(redimensionar(192), "brasao-192.png");
await salvar(redimensionar(512), "brasao-512.png");
// Maskable: o Android recorta; o brasao fica dentro da zona segura (circulo de 80%).
await comFundo(512, 0.76, "brasao-maskable-512.png");
// iPhone nao aceita transparencia.
await comFundo(180, 0.92, "brasao-apple-180.png");
await redimensionar(480)
  .webp({ quality: 90, alphaQuality: 100 })
  .toFile(`${destino}/brasao-login.webp`);
await favicon();

// O aviso de "sem internet" leva o brasao embutido: assim nao depende da rede.
const embutido = await redimensionar(192).webp({ quality: 82 }).toBuffer();
const pagina = "public/offline.html";
const html = await readFile(pagina, "utf8");
await writeFile(
  pagina,
  html.replace(
    /(<img id="brasao"[^>]*src=")[^"]*(")/,
    `$1data:image/webp;base64,${embutido.toString("base64")}$2`,
  ),
);
