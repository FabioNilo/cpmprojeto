import { z } from "zod";

const optionalText = z
  .string()
  .trim()
  .transform((value) => (value.length === 0 ? undefined : value));

const permissoes = z
  .array(z.string().trim().min(1).max(80))
  .max(100)
  .default([]);

export const createChefeSetorSchema = z.object({
  nome: z.string().trim().min(3).max(160),
  posto: optionalText.pipe(z.string().max(40).optional()),
  setor: z.string().trim().min(2).max(120),
  username: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .transform((value) => value.toLowerCase()),
  email: optionalText.pipe(z.string().email().optional()),
  cpf: optionalText
    .transform((value) => value?.replace(/\D/g, ""))
    .pipe(z.string().length(11).optional()),
  password: z.string().min(8).max(128),
  permissoes,
});

export const atualizarPermissoesChefeSetorSchema = z.object({
  usuarioId: z.string().uuid(),
  setor: z.string().trim().min(2).max(120),
  permissoes,
});
