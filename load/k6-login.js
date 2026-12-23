// Rajada de logins reais (formulario do /login, sem JS) para achar o teto de logins/segundo.
// Rodar SO contra copia local/staging com o banco de teste, nunca contra producao.
//   docker run --rm -i --add-host=host.docker.internal:host-gateway -e BASE=http://host.docker.internal:3000 \
//     -e LOGIN=admin -e SENHA='Admin@12345' grafana/k6 run - < load/k6-login.js
import http from "k6/http";
import { check } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE = __ENV.BASE || "http://localhost:3000";
const LOGIN = __ENV.LOGIN || "admin";
const SENHA = __ENV.SENHA || "Admin@12345";
const PICO = Number(__ENV.PICO || 60); // logins/s no pico

export const options = {
  scenarios: {
    rajada: {
      executor: "ramping-arrival-rate",
      startRate: 2, timeUnit: "1s", preAllocatedVUs: 100, maxVUs: 600,
      stages: [
        { target: Math.round(PICO / 4), duration: "30s" },
        { target: Math.round(PICO / 2), duration: "30s" },
        { target: PICO, duration: "60s" },
        { target: 0, duration: "15s" },
      ],
    },
  },
  thresholds: {
    login_ok: ["rate>0.99"],
    login_ms: ["p(95)<2000"],
  },
};

const loginMs = new Trend("login_ms", true);
const loginOk = new Rate("login_ok");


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
  if (!acao["$ACTION_KEY"] && !acao["$ACTION_1:0"]) { loginOk.add(false); return; }
    const t0 = Date.now();
  const r = logar(BASE, LOGIN, SENHA, acao);
  loginMs.add(Date.now() - t0);
  const ok = check(r, { "redireciona logado": (x) => x.status === 303 || x.status === 302 || x.status === 200 });
  loginOk.add(ok && (r.cookies && Object.keys(r.cookies).length > 0));
}
