-- SOMENTE LEITURA. Rodar na producao ANTES de publicar a migration
-- 20261216090000_corrige_fuso_datas, para ver o que sera alterado.
-- Em producao o schema e "cpm".
--
-- ANTES: confirme que o contêiner atual roda em UTC. Se nao responder UTC,
-- NAO publique: os horarios ja estariam certos e a migration somaria 3 h.
--   docker exec <contêiner do app> node -p "Intl.DateTimeFormat().resolvedOptions().timeZone"
SET search_path TO cpm;
BEGIN TRANSACTION READ ONLY;

-- 1. Comunicacoes que mudam.
--    "digitado" e o que a lista e o detalhe mostram hoje, e continuara sendo o
--    horario exibido depois. "gravado_depois" e o novo valor no banco (UTC).
--    conferir = 'SIM': o fato ficaria depois do proprio registro. Ou o horario
--    ja estava certo (registro feito fora do servidor), ou foi digitado errado.
SELECT o.numero,
       o.status,
       o.data_ocorrencia AS digitado,
       o.data_ocorrencia + INTERVAL '3 hours' AS gravado_depois,
       o.created_at AS registrado_em_utc,
       a.ip,
       CASE WHEN a.id IS NULL THEN 'sem hora (importacao)' ELSE 'formulario' END AS origem,
       CASE WHEN a.id IS NOT NULL
             AND o.data_ocorrencia + INTERVAL '3 hours' > o.created_at
            THEN 'SIM' ELSE '' END AS conferir
FROM ocorrencias o
LEFT JOIN LATERAL (
  SELECT a.id, a.ip FROM auditoria a
  WHERE a.acao = 'CRIACAO_OCORRENCIA' AND a.entidade_id = o.id::text
  LIMIT 1
) a ON true
WHERE a.id IS NOT NULL OR o.data_ocorrencia::time = TIME '00:00'
ORDER BY conferir DESC, o.data_ocorrencia;

-- 2. Envio e encerramento gravados sem hora (importacao): somam 3 h.
SELECT numero, enviada_em, encerrada_em
FROM ocorrencias
WHERE enviada_em::time = TIME '00:00' OR encerrada_em::time = TIME '00:00'
ORDER BY numero;

-- 3. Afastamentos cautelares: somam 3 h.
SELECT id, inicio_em, fim_previsto, fim_prorrogado
FROM afastamentos_cautelares
WHERE inicio_em::time = TIME '00:00';

-- 4. Vinculos de aluno (transferencia): somam 3 h.
SELECT id, data_entrada, data_saida
FROM aluno_vinculos_colegio
WHERE data_entrada::time = TIME '00:00' OR data_saida::time = TIME '00:00';

-- 5. Total de comunicacoes que NAO mudam.
SELECT count(*) AS comunicacoes_sem_mudanca
FROM ocorrencias o
WHERE o.data_ocorrencia::time <> TIME '00:00'
  AND NOT EXISTS (SELECT 1 FROM auditoria a
                  WHERE a.acao = 'CRIACAO_OCORRENCIA' AND a.entidade_id = o.id::text);

COMMIT;
