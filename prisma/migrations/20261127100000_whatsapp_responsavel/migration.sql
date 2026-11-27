-- AlterTable
ALTER TABLE "colegios" ADD COLUMN     "modelo_whatsapp" TEXT;

-- CreateTable
CREATE TABLE "envios_whatsapp" (
    "id" UUID NOT NULL,
    "colegio_id" UUID NOT NULL,
    "ocorrencia_aluno_id" UUID NOT NULL,
    "responsavel_id" UUID NOT NULL,
    "telefone" TEXT NOT NULL,
    "mensagem" TEXT NOT NULL,
    "enviado_por_id" UUID NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "envios_whatsapp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "envios_whatsapp_ocorrencia_aluno_id_criado_em_idx" ON "envios_whatsapp"("ocorrencia_aluno_id", "criado_em");

-- CreateIndex
CREATE INDEX "envios_whatsapp_colegio_id_criado_em_idx" ON "envios_whatsapp"("colegio_id", "criado_em");

-- AddForeignKey
ALTER TABLE "envios_whatsapp" ADD CONSTRAINT "envios_whatsapp_colegio_id_fkey" FOREIGN KEY ("colegio_id") REFERENCES "colegios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_whatsapp" ADD CONSTRAINT "envios_whatsapp_ocorrencia_aluno_id_fkey" FOREIGN KEY ("ocorrencia_aluno_id") REFERENCES "ocorrencia_alunos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_whatsapp" ADD CONSTRAINT "envios_whatsapp_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "responsaveis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "envios_whatsapp" ADD CONSTRAINT "envios_whatsapp_enviado_por_id_fkey" FOREIGN KEY ("enviado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Permissao nova (producao nao roda o seed): whatsapp.enviar.
INSERT INTO "permissoes" ("codigo", "nome", "descricao")
VALUES ('whatsapp.enviar', 'Enviar resumo por WhatsApp', 'Abre o WhatsApp com o resumo da comunicacao para o responsavel e registra o envio.')
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "perfil_permissoes" ("perfil_id", "permissao_id")
SELECT p."id", q."id"
FROM "perfis" p CROSS JOIN "permissoes" q
WHERE q."codigo" = 'whatsapp.enviar'
  AND p."codigo" IN ('ADMINISTRADOR', 'DIRETOR_PM', 'DIRETOR_ADJUNTO', 'CHEFE_CORPO_ALUNOS', 'COMANDANTE_COMPANHIA', 'COMANDANTE_PELOTAO')
ON CONFLICT DO NOTHING;
