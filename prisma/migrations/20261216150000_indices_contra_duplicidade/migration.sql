-- Fase 2 (ADR-0001): segunda barreira contra duplicidade, no proprio banco.
-- ANTES de publicar, rode docs/sql/previa-duplicidades.sql: se houver
-- duplicata, a criacao do indice falha e o sistema nao sobe.

-- Numeros oficiais nao se repetem (vazios continuam permitidos).
-- O historico importado repete numero de processo e usa o mesmo boletim
-- ("BIC 1") em centenas de sancoes: isso e legitimo e fica de fora. A regra
-- vale so para numeros gerados pelo sistema.
CREATE UNIQUE INDEX "ocorrencia_alunos_numero_gerado_unico" ON "ocorrencia_alunos"("numero_processo") WHERE "numero_sequencial" IS NOT NULL;
CREATE UNIQUE INDEX "decisoes_numero_key" ON "decisoes"("numero");
CREATE UNIQUE INDEX "sancoes_boletim_gerado_unico" ON "sancoes"("numero_publicacao") WHERE "numero_publicacao" LIKE '%-BI/%';
CREATE UNIQUE INDEX "reconsideracoes_numero_key" ON "reconsideracoes"("numero");
CREATE UNIQUE INDEX "sindicancias_numero_key" ON "sindicancias"("numero");
CREATE UNIQUE INDEX "conselhos_disciplinares_numero_key" ON "conselhos_disciplinares"("numero");

-- Indices parciais (o schema.prisma nao consegue declarar).
CREATE UNIQUE INDEX "decisoes_uma_ativa_por_processo" ON "decisoes"("ocorrencia_aluno_id") WHERE "revogado_em" IS NULL;
CREATE UNIQUE INDEX "sancoes_uma_vigente_por_processo" ON "sancoes"("ocorrencia_aluno_id") WHERE "status" <> 'ANULADA';
CREATE UNIQUE INDEX "reconsideracoes_uma_pendente_por_sancao" ON "reconsideracoes"("sancao_id") WHERE "status" = 'PENDENTE';
CREATE UNIQUE INDEX "movimentos_uma_restauracao_por_sancao" ON "movimentos_pontuacao"("origem_id") WHERE "origem_tipo" = 'sancao_restauracao';
