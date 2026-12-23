// Uso normal: N pessoas logadas navegando (abre uma tela a cada 5-20 s). Mede o teto de pessoas online.
// Uma unica conta e reutilizada, entao e carga de leitura, nao de dados distintos.
import http from "k6/http";
import { sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE = __ENV.BASE || "http://localhost:3000";
const LOGIN = __ENV.LOGIN || "admin";
const SENHA = __ENV.SENHA || "Admin@12345";
const ONLINE = Number(__ENV.ONLINE || 300);
const TELAS = (__ENV.TELAS || "/dashboard,/disciplina/ocorrencias,/disciplina/painel,/alunos").split(",");

export const options = {
  scenarios: {
    online: {
      executor: "ramping-vus", startVUs: 0,
      stages: [
        { target: Math.round(ONLINE / 3), duration: "60s" },
        { target: ONLINE, duration: "90s" },
        { target: ONLINE, duration: "120s" },
        { target: 0, duration: "15s" },
      ],
    },
  },
  thresholds: { tela_ok: ["rate>0.99"], tela_ms: ["p(95)<1500"] },
};
const telaMs = new Trend("tela_ms", true);
const telaOk = new Rate("tela_ok");


// Copia todos os campos ocultos $ACTION_* do formulario (React 19 / Next 15) para postar sem JS.
function camposAcao(html) {
  const campos = {};
  const re = /<input[^>]*type="hidden"[^>]*>/g;
  let m;
  while ((m = re.exec(html || "")) !== null) {
    const nome = m[0].match(/name="([^"]*)"/);
    const valor = m[0].match(/value="([^"]*)"/);
    if (nome && nome[1].indexOf("$ACTION") === 0) {
      campos[nome[1]] = valor ? valor[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&") : "";
    }
  }
  return campos;
}

// Server actions do Next exigem multipart/form-data; k6 so envia isso se montarmos o corpo.
function multipart(campos) {
  const b = "----k6" + Math.random().toString(16).slice(2);
  let corpo = "";
  for (const k of Object.keys(campos)) {
    corpo += "--" + b + "\r\nContent-Disposition: form-data; name=\"" + k + "\"\r\n\r\n" + campos[k] + "\r\n";
  }
  corpo += "--" + b + "--\r\n";
  return { corpo, tipo: "multipart/form-data; boundary=" + b };
}
function logar(BASE, LOGIN, SENHA, acao) {
  const mp = multipart(Object.assign({}, acao, { identifier: LOGIN, password: SENHA }));
  return http.post(BASE + "/login", mp.corpo, { headers: { "Content-Type": mp.tipo }, redirects: 0 });
}

export default function () {
  const pagina = http.get(`${BASE}/login`);
  const acao = camposAcao(pagina.body);
  if (!acao["$ACTION_KEY"] && !acao["$ACTION_1:0"]) return;
  const lg = logar(BASE, LOGIN, SENHA, acao);
  // O cookie vem com Secure e o k6 nao o reenvia por http: monta o cabecalho a mao.
  const sess = lg.cookies["cpm_session"] && lg.cookies["cpm_session"][0].value;
  const fim = lg.cookies["cpm_sessao_fim"] && lg.cookies["cpm_sessao_fim"][0].value;
  if (!sess) { telaOk.add(false); return; }
  const cab = { headers: { Cookie: "cpm_session=" + sess + "; cpm_sessao_fim=" + fim }, redirects: 0 };
  // Sessao dura 30 min na regra atual; um teste curto nao a expira.
  for (let i = 0; i < 12; i++) {
    const t = TELAS[Math.floor(Math.random() * TELAS.length)];
    const r = http.get(`${BASE}${t}`, cab);
    telaMs.add(r.timings.duration);
    telaOk.add(r.status === 200); // 3xx = voltou para o login: nao conta como sucesso
    sleep(5 + Math.random() * 15);
  }
}
