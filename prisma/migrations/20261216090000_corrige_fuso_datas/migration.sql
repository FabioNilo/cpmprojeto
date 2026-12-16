-- Correcao unica dos dados gravados antes do ADR-0002. Os valores eram lidos
-- como UTC, mas foram digitados no horario da Bahia (UTC-3).
--
-- Entram:
--   1. "Data do fato" das comunicacoes criadas pelo formulario no servidor de
--      producao (CRIACAO_OCORRENCIA na auditoria, com IP que nao e o da propria
--      maquina). Registro com IP ::1/127.0.0.1 veio de um servidor local, no
--      fuso da Bahia, e ja foi gravado certo;
--   2. datas sem hora gravadas exatamente a meia-noite UTC (importacao do
--      historico, inicio de afastamento, transferencia de aluno), que passariam
--      a aparecer no dia anterior.
-- Datas geradas pelo sistema (auditoria, envio, ciencia...) ja estavam certas.
--
-- O valor antigo de cada linha alterada fica na auditoria (CORRECAO_FUSO).

-- Comunicacoes ------------------------------------------------------------
INSERT INTO "auditoria" ("id", "colegio_id", "acao", "entidade", "entidade_id", "dados_anteriores")
SELECT gen_random_uuid(), o."colegio_id", 'CORRECAO_FUSO', 'ocorrencias', o."id"::text,
       jsonb_build_object(
         'dataOcorrencia', o."data_ocorrencia",
         'enviadaEm', o."enviada_em",
         'encerradaEm', o."encerrada_em")
FROM "ocorrencias" o
WHERE o."data_ocorrencia"::time = TIME '00:00'
   OR o."enviada_em"::time = TIME '00:00'
   OR o."encerrada_em"::time = TIME '00:00'
   OR EXISTS (SELECT 1 FROM "auditoria" a
              WHERE a."acao" = 'CRIACAO_OCORRENCIA' AND a."entidade_id" = o."id"::text
                AND COALESCE(a."ip", '') NOT IN ('::1', '127.0.0.1', '::ffff:127.0.0.1'));

UPDATE "ocorrencias" o
SET "data_ocorrencia" = o."data_ocorrencia" + INTERVAL '3 hours'
WHERE o."data_ocorrencia"::time = TIME '00:00'
   OR EXISTS (SELECT 1 FROM "auditoria" a
              WHERE a."acao" = 'CRIACAO_OCORRENCIA' AND a."entidade_id" = o."id"::text
                AND COALESCE(a."ip", '') NOT IN ('::1', '127.0.0.1', '::ffff:127.0.0.1'));

UPDATE "ocorrencias" SET "enviada_em" = "enviada_em" + INTERVAL '3 hours'
WHERE "enviada_em"::time = TIME '00:00';

UPDATE "ocorrencias" SET "encerrada_em" = "encerrada_em" + INTERVAL '3 hours'
WHERE "encerrada_em"::time = TIME '00:00';

-- Afastamento cautelar (o fim e calculado a partir do inicio) ---------------
INSERT INTO "auditoria" ("id", "colegio_id", "acao", "entidade", "entidade_id", "dados_anteriores")
SELECT gen_random_uuid(), "colegio_id", 'CORRECAO_FUSO', 'afastamentos_cautelares', "id"::text,
       jsonb_build_object(
         'inicioEm', "inicio_em",
         'fimPrevisto', "fim_previsto",
         'fimProrrogado', "fim_prorrogado")
FROM "afastamentos_cautelares"
WHERE "inicio_em"::time = TIME '00:00';

UPDATE "afastamentos_cautelares"
SET "inicio_em" = "inicio_em" + INTERVAL '3 hours',
    "fim_previsto" = "fim_previsto" + INTERVAL '3 hours',
    "fim_prorrogado" = "fim_prorrogado" + INTERVAL '3 hours'
WHERE "inicio_em"::time = TIME '00:00';

-- Transferencia de aluno ----------------------------------------------------
INSERT INTO "auditoria" ("id", "colegio_id", "acao", "entidade", "entidade_id", "dados_anteriores")
SELECT gen_random_uuid(), "colegio_id", 'CORRECAO_FUSO', 'aluno_vinculos_colegio', "id"::text,
       jsonb_build_object('dataEntrada', "data_entrada", 'dataSaida', "data_saida")
FROM "aluno_vinculos_colegio"
WHERE "data_entrada"::time = TIME '00:00' OR "data_saida"::time = TIME '00:00';

UPDATE "aluno_vinculos_colegio" SET "data_entrada" = "data_entrada" + INTERVAL '3 hours'
WHERE "data_entrada"::time = TIME '00:00';

UPDATE "aluno_vinculos_colegio" SET "data_saida" = "data_saida" + INTERVAL '3 hours'
WHERE "data_saida"::time = TIME '00:00';
