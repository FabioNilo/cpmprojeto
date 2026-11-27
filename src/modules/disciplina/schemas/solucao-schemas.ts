import { z } from "zod";

import { SOLUCAO_MAX, SOLUCAO_MIN } from "../services/solucao-rules";

export const registrarSolucaoSchema = z.object({
  ocorrenciaAlunoId: z.string().uuid(),
  solucao: z.string().trim().min(SOLUCAO_MIN).max(SOLUCAO_MAX),
});
