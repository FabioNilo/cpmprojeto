-- Chefe de setor (permissoes cadastradas por usuario) e modo de entrada do
-- PM-pai (SERVICO / RESPONSAVEL). Migration SOMENTE ADITIVA: colunas novas
-- anuladas por padrao, uma tabela nova vazia e um perfil novo. Nenhum indice
-- unico novo sobre dados existentes; as 14 contas do Corpo de Alunos nao sao
-- tocadas (modo nulo = conta de um modo so, comportamento atual).

ALTER TABLE "usuario_colegios" ADD COLUMN "setor" TEXT;
ALTER TABLE "sessoes" ADD COLUMN "modo" TEXT;
ALTER TABLE "auditoria" ADD COLUMN "modo" TEXT;

CREATE TABLE "usuario_colegio_permissoes" (
    "usuario_colegio_id" UUID NOT NULL,
    "permissao_id" INTEGER NOT NULL,
    "concedida_por_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_colegio_permissoes_pkey" PRIMARY KEY ("usuario_colegio_id","permissao_id")
);

ALTER TABLE "usuario_colegio_permissoes" ADD CONSTRAINT "usuario_colegio_permissoes_usuario_colegio_id_fkey" FOREIGN KEY ("usuario_colegio_id") REFERENCES "usuario_colegios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "usuario_colegio_permissoes" ADD CONSTRAINT "usuario_colegio_permissoes_permissao_id_fkey" FOREIGN KEY ("permissao_id") REFERENCES "permissoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Perfil CHEFE_DE_SETOR (idempotente; o seed tambem o upserta). Nasce so com
-- acesso ao inicio (dashboard.access) - o resto e cadastrado por usuario.
INSERT INTO "perfis" ("codigo", "nome", "descricao", "sistema", "ativo", "updated_at")
VALUES ('CHEFE_DE_SETOR', 'Chefe de setor', 'Permissoes cadastradas individualmente por um administrador', true, true, CURRENT_TIMESTAMP)
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p."id", pm."id"
FROM "perfis" p, "permissoes" pm
WHERE p."codigo" = 'CHEFE_DE_SETOR' AND pm."codigo" = 'dashboard.access'
ON CONFLICT DO NOTHING;
