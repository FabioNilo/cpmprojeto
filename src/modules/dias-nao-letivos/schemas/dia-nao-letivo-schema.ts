import { z } from "zod";

export const criarDiaNaoLetivoSchema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
  motivo: z.string().trim().min(3, "Informe o motivo.").max(120),
});

export const removerDiaNaoLetivoSchema = z.object({
  id: z.string().uuid(),
});
