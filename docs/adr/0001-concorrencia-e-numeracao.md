# ADR-0001: Concorrência nas ações disciplinares e numeração

**Status:** Aceito (2026-12-16): envio na Fase 1, o restante na Fase 2

## Contexto

O número oficial sai de `sequencias_numeracao`, uma linha por (colégio, escopo, ano),
com `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`. Duas comunicações **diferentes**
enviadas ao mesmo tempo recebem números diferentes: o contador está correto.

O problema é duas pessoas (ou duas abas) agindo sobre o **mesmo registro**. Várias
ações leem o estado, decidem e só depois gravam, sem trava (READ COMMITTED).

Reproduzido em 16/12/2026 num banco de teste local: dois envios simultâneos do mesmo
rascunho geraram dois registros de auditoria, números 0001 e 0002, e o 0001 ficou órfão.

## Decisão (proposta)

1. Manter a tabela `sequencias_numeracao`.
2. Toda mudança de estado começa "tomando posse": `updateMany` com o estado esperado no
   `where`; se `count = 0`, outra pessoa já fez. Onde a regra olha vários registros,
   travar a ocorrência (`SELECT ... FOR NO KEY UPDATE`) e ler tudo pela transação.
   Ordem das travas: ocorrência, depois contador.
3. Índices UNIQUE (inclusive parciais) como segunda barreira.
4. Ano da numeração calculado em `America/Bahia` (ver ADR-0002).

## Alternativas

- SERIALIZABLE: cobre tudo, mas exige repetir a transação em todas as ações.
- Sequence nativa do Postgres: pula número quando há rollback.
- Só desabilitar o botão: não protege contra dois usuários.
- Só constraints: não impede o envio duplo (é a mesma linha sendo sobrescrita).

## Consequências

Ações sobre o mesmo registro passam a ser enfileiradas (milissegundos). A segunda pessoa
precisa ver "já foi feito por outra pessoa, atualize a tela". A migration exige conferir
antes se já há duplicados: ela roda na subida do contêiner e, se falhar, o app não sobe.

## Como ficou na Fase 2

- Em vez de um `updateMany` condicional em cada ação, todas travam primeiro a linha da
  ocorrência (`services/trava-ocorrencia.ts`) e só então leem e gravam. É um padrão só,
  fácil de conferir: **ação nova que muda um processo começa pela trava**.
- Transferência, ajuste, elogio e ficha travam a linha do aluno.
- Ajuste e elogio idênticos, da mesma pessoa, em menos de 60 s são recusados.
- Índices únicos na migration `20261216150000`. Antes de publicar, rodar
  `docs/sql/previa-duplicidades.sql`.

- Os índices de número valem só para o que o sistema gera. O histórico importado repete
  número de processo e compartilha boletim; a primeira publicação falhou por isso
  (16/12/2026). **Conferir regra nova de banco sempre contra os dados reais.**

### Ficou em aberto
- Várias sindicâncias, conselhos ou afastamentos abertos para o mesmo caso: *a confirmar*.
- Reativar aluno num colégio sem olhar o vínculo ativo em outro: *a confirmar*.
