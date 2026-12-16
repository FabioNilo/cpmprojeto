-- SOMENTE LEITURA. Rodar na producao ANTES de publicar a migration
-- 20261216090000_corrige_fuso_datas, para ver o que sera alterado.
-- Em producao o schema e "cpm".
SET search_path TO cpm;
BEGIN TRANSACTION READ ONLY;

SELECT 'ocorrencias (formulario)' AS origem, count(*)
FROM ocorrencias o
WHERE EXISTS (SELECT 1 FROM auditoria a
              WHERE a.acao = 'CRIACAO_OCORRENCIA' AND a.entidade_id = o.id::text)
UNION ALL
SELECT 'ocorrencias (sem hora, meia-noite UTC)', count(*)
FROM ocorrencias o
WHERE o.data_ocorrencia::time = TIME '00:00'
  AND NOT EXISTS (SELECT 1 FROM auditoria a
                  WHERE a.acao = 'CRIACAO_OCORRENCIA' AND a.entidade_id = o.id::text)
UNION ALL
SELECT 'ocorrencias que NAO mudam', count(*)
FROM ocorrencias o
WHERE o.data_ocorrencia::time <> TIME '00:00'
  AND NOT EXISTS (SELECT 1 FROM auditoria a
                  WHERE a.acao = 'CRIACAO_OCORRENCIA' AND a.entidade_id = o.id::text)
UNION ALL
SELECT 'afastamentos', count(*) FROM afastamentos_cautelares WHERE inicio_em::time = TIME '00:00'
UNION ALL
SELECT 'vinculos de aluno', count(*) FROM aluno_vinculos_colegio
WHERE data_entrada::time = TIME '00:00' OR data_saida::time = TIME '00:00';

-- Lista das comunicacoes do formulario, com o horario antes e depois (Bahia).
SELECT o.numero, o.status,
       (o.data_ocorrencia AT TIME ZONE 'UTC') AT TIME ZONE 'America/Bahia' AS aparece_hoje_como,
       ((o.data_ocorrencia + INTERVAL '3 hours') AT TIME ZONE 'UTC') AT TIME ZONE 'America/Bahia' AS ficara
FROM ocorrencias o
WHERE EXISTS (SELECT 1 FROM auditoria a
              WHERE a.acao = 'CRIACAO_OCORRENCIA' AND a.entidade_id = o.id::text)
ORDER BY o.data_ocorrencia;

COMMIT;
