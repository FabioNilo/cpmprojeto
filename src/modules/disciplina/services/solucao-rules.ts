import type { StatusOcorrencia } from "../constants";

// Solucao do Corpo de Alunos: so depois que a comunicacao foi enviada (o
// processo ja tem numero) e enquanto ela nao foi arquivada. Continua editavel
// depois de decidida/encerrada - a auditoria guarda cada versao anterior.
const SEM_SOLUCAO: readonly StatusOcorrencia[] = ["RASCUNHO", "ARQUIVADA"];

export function podeRegistrarSolucao(statusOcorrencia: StatusOcorrencia): boolean {
  return !SEM_SOLUCAO.includes(statusOcorrencia);
}

export const SOLUCAO_MIN = 5;
export const SOLUCAO_MAX = 4000;

// "Aquiescencia": o responsavel confirma que foi informado do resultado. So
// faz sentido quando ha resultado (solucao registrada ou decisao vigente) e
// uma unica vez por processo.
export function podeConfirmarCienciaResultado(input: {
  statusOcorrencia: StatusOcorrencia;
  temSolucao: boolean;
  temDecisaoVigente: boolean;
  jaTemCienciaResultado: boolean;
}): boolean {
  if (input.jaTemCienciaResultado) {
    return false;
  }
  if (SEM_SOLUCAO.includes(input.statusOcorrencia)) {
    return false;
  }
  return input.temSolucao || input.temDecisaoVigente;
}

// Rotulo exibido para Ciencia.sobre (DECISAO aparece como "Resultado").
export function rotuloCiencia(sobre: string): string {
  return sobre === "DECISAO" ? "Resultado" : "Comunicação";
}

export function construirNotificacaoSolucao(input: {
  numeroProcesso: string | null;
  alunoNome: string;
}): { titulo: string; mensagem: string } {
  return {
    titulo: input.numeroProcesso
      ? `Solução registrada — ${input.numeroProcesso}`
      : "Solução registrada",
    mensagem:
      `O Corpo de Alunos registrou a solução da comunicação envolvendo ${input.alunoNome}. ` +
      "Acesse o portal para ler e confirmar que foi informado(a) do resultado.",
  };
}
