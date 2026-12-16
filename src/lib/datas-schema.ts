import { z } from "zod";

import { lerCampoBahia } from "./datas";

// Campo `date`/`datetime-local` de formulario, lido no horario da Bahia.
export const campoDataBahia = z.string().transform((valor, ctx) => {
  const data = lerCampoBahia(valor);
  if (!data) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Data inválida" });
    return z.NEVER;
  }
  return data;
});
