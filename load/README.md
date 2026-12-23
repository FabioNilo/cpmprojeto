# Teste de carga (k6)

Nunca rodar contra producao. Subir app local com banco de teste (`npm run db:test:up`, migrate, seed, `npm run build && npm start`).

1. `node load/bench-hash.mjs`: custo de senha por login nesta maquina (sem rede).
2. `k6-login.js`: rajada de logins (teto de logins/s). Variaveis: BASE, LOGIN, SENHA, PICO.
3. `k6-navegacao.js`: pessoas online navegando. Variaveis: BASE, LOGIN, SENHA, ONLINE, TELAS.

k6 via Docker: `docker run --rm -i --add-host=host.docker.internal:host-gateway -e BASE=http://host.docker.internal:3000 grafana/k6 run - < load/k6-login.js`
Observar em paralelo: `docker stats` e conexoes do Postgres.
