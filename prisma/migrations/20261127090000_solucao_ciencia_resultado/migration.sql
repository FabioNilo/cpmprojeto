-- AlterEnum
ALTER TYPE "MeioCiencia" ADD VALUE 'WHATSAPP';

-- AlterTable
ALTER TABLE "ocorrencia_alunos" ADD COLUMN     "solucao" TEXT,
ADD COLUMN     "solucao_registrada_em" TIMESTAMP(3),
ADD COLUMN     "solucao_registrada_por_id" UUID;

-- AddForeignKey
ALTER TABLE "ocorrencia_alunos" ADD CONSTRAINT "ocorrencia_alunos_solucao_registrada_por_id_fkey" FOREIGN KEY ("solucao_registrada_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Permissao nova (producao nao roda o seed): solucoes.registrar para os
-- perfis que conduzem o processo (os que tem ocorrencias.manage) + admin.
INSERT INTO "permissoes" ("codigo", "nome", "descricao")
VALUES ('solucoes.registrar', 'Registrar solucao do Corpo de Alunos',
        'Registra e edita a solucao dada a cada processo de uma comunicacao.')
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p."id", q."id"
FROM "perfis" p CROSS JOIN "permissoes" q
WHERE q."codigo" = 'solucoes.registrar'
  AND p."codigo" IN ('ADMINISTRADOR', 'DIRETOR_PM', 'DIRETOR_ADJUNTO',
                     'CHEFE_CORPO_ALUNOS', 'COMANDANTE_COMPANHIA', 'COMANDANTE_PELOTAO')
ON CONFLICT DO NOTHING;
