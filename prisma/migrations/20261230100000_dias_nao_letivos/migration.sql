-- Calendario de dias nao letivos por colegio (feriados locais, recesso, ponto
-- facultativo), usado para contar os 5 dias LETIVOS do afastamento cautelar.
-- Migration SOMENTE ADITIVA: uma tabela nova e vazia; nenhum dado existente e
-- tocado. Os feriados nacionais e o 2 de julho vem do codigo, nao desta tabela.

CREATE TABLE "dias_nao_letivos" (
    "id" UUID NOT NULL,
    "colegio_id" UUID NOT NULL,
    "data" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "criado_por_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dias_nao_letivos_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "dias_nao_letivos_colegio_id_data_key" ON "dias_nao_letivos"("colegio_id", "data");

ALTER TABLE "dias_nao_letivos" ADD CONSTRAINT "dias_nao_letivos_colegio_id_fkey" FOREIGN KEY ("colegio_id") REFERENCES "colegios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
