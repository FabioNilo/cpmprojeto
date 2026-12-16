-- Somente leitura. Rode ANTES de publicar a Fase 2.
-- Resultado esperado: nenhuma linha. Cada linha impediria a criacao de um indice.
SET search_path TO cpm;
BEGIN TRANSACTION READ ONLY;

SELECT 'numero de processo repetido' AS problema, numero_processo AS chave, count(*) AS vezes
  FROM ocorrencia_alunos WHERE numero_processo IS NOT NULL AND numero_sequencial IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de decisao repetido', numero, count(*)
  FROM decisoes WHERE numero IS NOT NULL GROUP BY 2 HAVING count(*) > 1
UNION ALL
SELECT 'numero de boletim repetido', numero_publicacao, count(*)
  FROM sancoes WHERE numero_publicacao LIKE '%-BI/%' GROUP BY 2 HAVING count(*) > 1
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

-- Contador atrasado: o proximo numero gerado ja existiria e a acao falharia
-- sempre. Tambem tem de voltar sem nenhuma linha.
WITH usados AS (
  SELECT o.colegio_id, 'OCORRENCIA' AS escopo, p.ano_numeracao AS ano, p.numero_sequencial AS seq
    FROM ocorrencia_alunos p JOIN ocorrencias o ON o.id = p.ocorrencia_id
  UNION ALL
  SELECT o.colegio_id, 'DECISAO', d.ano_numeracao, d.sequencial
    FROM decisoes d JOIN ocorrencia_alunos p ON p.id = d.ocorrencia_aluno_id
    JOIN ocorrencias o ON o.id = p.ocorrencia_id
  UNION ALL
  SELECT o.colegio_id, 'SANCAO', s.ano_numeracao, s.sequencial
    FROM sancoes s JOIN ocorrencia_alunos p ON p.id = s.ocorrencia_aluno_id
    JOIN ocorrencias o ON o.id = p.ocorrencia_id
  UNION ALL
  SELECT o.colegio_id, 'RECONSIDERACAO', r.ano_numeracao, r.sequencial
    FROM reconsideracoes r JOIN ocorrencia_alunos p ON p.id = r.ocorrencia_aluno_id
    JOIN ocorrencias o ON o.id = p.ocorrencia_id
  UNION ALL
  SELECT colegio_id, 'SINDICANCIA', ano_numeracao, sequencial FROM sindicancias
  UNION ALL
  SELECT colegio_id, 'CONSELHO', ano_numeracao, sequencial FROM conselhos_disciplinares
)
SELECT 'contador atrasado' AS problema, u.colegio_id, u.escopo, u.ano,
       max(u.seq) AS maior_usado, c.valor AS contador
  FROM usados u
  LEFT JOIN sequencias_numeracao c
    ON c.colegio_id = u.colegio_id AND c.escopo = u.escopo AND c.ano = u.ano
 WHERE u.seq IS NOT NULL
 GROUP BY u.colegio_id, u.escopo, u.ano, c.valor
HAVING c.valor IS NULL OR max(u.seq) > c.valor;

ROLLBACK;
