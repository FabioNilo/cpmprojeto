# ADR-0002: Datas e horários no fuso da Bahia

**Status:** Aceito (2026-12-16), implementado na Fase 1

## Contexto

O `Dockerfile` (`node:22-alpine`) e o `docker-compose.yml` não definem `TZ`, então, salvo
configuração no Easypanel (**a confirmar em produção**), o servidor roda em UTC.

Reproduzido localmente com o servidor em UTC, às 06:17 de Salvador: auditoria mostrou
09:17 e "Enviada em" mostrou 09:17.

Há dois problemas diferentes:

1. **Exibição.** Instantes gerados pelo sistema (auditoria, envio, ciência...) estão
   gravados certos, em UTC. Só a tela formata sem `timeZone`. **Não há dado a corrigir.**
2. **Entrada.** O "Data e hora do fato" (`datetime-local`) é lido como UTC: 08:00 digitado
   vira 08:00Z (05:00 na Bahia). Parece certo nas telas que formatam sem fuso, mas o
   instante gravado está 3 h errado.

## Decisão (proposta)

- Gravar sempre o instante em UTC.
- Um único módulo (`src/lib/datas.ts`) para formatar, ler formulário e calcular o ano,
  sempre em `America/Bahia`. Campos só de data são tratados como data, sem conversão de fuso
  (senão aparecem no dia anterior).
- Corrigir leitura e exibição **no mesmo deploy**, junto com a correção dos dados.
- Não depender só de `TZ` no contêiner.

## Onde mexer

- Telas sem `timeZone`: auditoria (lista e detalhe), detalhe da ocorrência (`formatarData`),
  lista de ocorrências, reconsiderações, comportamento, responsáveis, usuários, portal,
  análise do processo.
- Documentos: `pm-documento.ts`, `fad-documento.ts`, `modelos-documento.ts`.
- Filtro De/Até da auditoria (`list-auditoria.ts`) e CSV (`auditoria-csv.ts`, hoje em UTC).
- Ano da numeração: `new Date().getFullYear()` nas ações. Em 31/12, das 21h à meia-noite,
  o número sai com o ano seguinte.
- Formulário de edição (`toISOString().slice(0, 16)`).

## Correção dos dados

Somar 3 h **apenas** nas ocorrências criadas pelo formulário (as que têm
`CRIACAO_OCORRENCIA` na auditoria). Os registros importados do histórico não passaram por
essa leitura e não podem ser deslocados. Fazer backup e listar antes de alterar.

**Achado na prévia de produção (16/12/2026):** 6 comunicações foram registradas com IP `::1`,
por um servidor local (fuso da Bahia) ligado ao banco de produção, e já estão certas. A
migration não desloca registros com IP da própria máquina.
