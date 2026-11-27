-- CreateEnum
CREATE TYPE "TipoAusencia" AS ENUM ('FALTA', 'ATRASO');

-- CreateEnum
CREATE TYPE "StatusAusencia" AS ENUM ('PENDENTE', 'ACEITA', 'NAO_ACEITA');

-- AlterEnum
ALTER TYPE "CategoriaAnexo" ADD VALUE 'AUSENCIA';

-- AlterEnum
ALTER TYPE "TipoNotificacaoResponsavel" ADD VALUE 'RESPOSTA_AUSENCIA';

-- AlterTable
ALTER TABLE "anexos" ADD COLUMN     "aviso_ausencia_id" UUID;

-- CreateTable
CREATE TABLE "avisos_ausencia" (
    "id" UUID NOT NULL,
    "colegio_id" UUID NOT NULL,
    "aluno_id" UUID NOT NULL,
    "responsavel_id" UUID NOT NULL,
    "tipo" "TipoAusencia" NOT NULL,
    "data_inicio" DATE NOT NULL,
    "data_fim" DATE,
    "hora_chegada" TEXT,
    "motivo" TEXT NOT NULL,
    "status" "StatusAusencia" NOT NULL DEFAULT 'PENDENTE',
    "parecer" TEXT,
    "analisado_por_id" UUID,
    "analisado_em" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avisos_ausencia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "avisos_ausencia_colegio_id_status_criado_em_idx" ON "avisos_ausencia"("colegio_id", "status", "criado_em");

-- CreateIndex
CREATE INDEX "avisos_ausencia_aluno_id_data_inicio_idx" ON "avisos_ausencia"("aluno_id", "data_inicio");

-- CreateIndex
CREATE INDEX "avisos_ausencia_responsavel_id_criado_em_idx" ON "avisos_ausencia"("responsavel_id", "criado_em");

-- CreateIndex
CREATE INDEX "anexos_aviso_ausencia_id_idx" ON "anexos"("aviso_ausencia_id");

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_aviso_ausencia_id_fkey" FOREIGN KEY ("aviso_ausencia_id") REFERENCES "avisos_ausencia"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_ausencia" ADD CONSTRAINT "avisos_ausencia_colegio_id_fkey" FOREIGN KEY ("colegio_id") REFERENCES "colegios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_ausencia" ADD CONSTRAINT "avisos_ausencia_aluno_id_fkey" FOREIGN KEY ("aluno_id") REFERENCES "alunos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_ausencia" ADD CONSTRAINT "avisos_ausencia_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "responsaveis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_ausencia" ADD CONSTRAINT "avisos_ausencia_analisado_por_id_fkey" FOREIGN KEY ("analisado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Permissao nova (producao nao roda o seed): ausencias.informar.
INSERT INTO "permissoes" ("codigo", "nome", "descricao")
VALUES ('ausencias.informar', 'Informar faltas e atrasos', 'Responsavel informa falta ou atraso do aluno no portal, com motivo e anexos.')
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p."id", q."id"
FROM "perfis" p CROSS JOIN "permissoes" q
WHERE q."codigo" = 'ausencias.informar'
  AND p."codigo" IN ('ADMINISTRADOR', 'RESPONSAVEL')
ON CONFLICT DO NOTHING;

-- Permissao nova (producao nao roda o seed): ausencias.read.
INSERT INTO "permissoes" ("codigo", "nome", "descricao")
VALUES ('ausencias.read', 'Ver faltas e atrasos informados', 'Lista os avisos de falta/atraso enviados pelos responsaveis.')
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p."id", q."id"
FROM "perfis" p CROSS JOIN "permissoes" q
WHERE q."codigo" = 'ausencias.read'
  AND p."codigo" IN ('ADMINISTRADOR', 'DIRETOR_PM', 'DIRETOR_ADJUNTO', 'CHEFE_CORPO_ALUNOS', 'COMANDANTE_COMPANHIA', 'COMANDANTE_PELOTAO')
ON CONFLICT DO NOTHING;

-- Permissao nova (producao nao roda o seed): ausencias.analisar.
INSERT INTO "permissoes" ("codigo", "nome", "descricao")
VALUES ('ausencias.analisar', 'Analisar faltas e atrasos', 'Marca o aviso de falta/atraso como aceito ou nao aceito, com parecer.')
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p."id", q."id"
FROM "perfis" p CROSS JOIN "permissoes" q
WHERE q."codigo" = 'ausencias.analisar'
  AND p."codigo" IN ('ADMINISTRADOR', 'DIRETOR_PM', 'DIRETOR_ADJUNTO', 'CHEFE_CORPO_ALUNOS')
ON CONFLICT DO NOTHING;
