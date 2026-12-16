-- Somente leitura. Rode ANTES de publicar a Fase 2.
-- Resultado esperado: nenhuma linha. Cada linha impediria a criacao de um indice.
SET search_path TO cpm;
BEGIN TRANSACTION READ ONLY;

SELECT 'numero de processo repetido' AS problema, numero_processo AS chave, count(*) AS vezes
  FROM ocorrencia_alunos WHERE numero_processo IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de decisao repetido', numero, count(*)
  FROM decisoes WHERE numero IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de boletim repetido', numero_publicacao, count(*)
  FROM sancoes WHERE numero_publicacao IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de despacho repetido', numero, count(*)
  FROM reconsideracoes WHERE numero IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de sindicancia repetido', numero, count(*)
  FROM sindicancias WHERE numero IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de conselho repetido', numero, count(*)
  FROM conselhos_disciplinares WHERE numero IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'processo com duas decisoes ativas', ocorrencia_aluno_id::text, count(*)
  FROM decisoes WHERE revogado_em IS NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'processo com duas sancoes vigentes', ocorrencia_aluno_id::text, count(*)
  FROM sancoes WHERE status <> 'ANULADA' GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'sancao com duas reconsideracoes pendentes', sancao_id::text, count(*)
  FROM reconsideracoes WHERE status = 'PENDENTE' GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'sancao restaurada duas vezes', origem_id, count(*)
  FROM movimentos_pontuacao WHERE origem_tipo = 'sancao_restauracao' GROUP BY 2 HAVING count(*) > 1;

ROLLBACK;
