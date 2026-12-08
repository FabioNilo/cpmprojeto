// Comunicacao disciplinar no formato do formulario em papel do CPM (ver
// docs/Comunicacao e Enquadramento.pdf): A4 deitado, duas colunas, uma folha
// por aluno. Relato que nao cabe continua em folha seguinte, nunca e cortado.
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";

import { quebrarLinhas, sanitizar } from "./texto";

export type DadosComunicacao = {
  unidade: string;
  cidade?: string | null;
  numeroProcesso?: string | null;
  materia?: string | null;
  dataOcorrencia: Date;
  local?: string | null;
  comunicante: string;
  comunicantePosto?: string | null;
  aluno: string;
  matricula?: string | null;
  serie?: string | null;
  turma?: string | null;
  transgressao?: string | null;
  descricao: string;
  chefeCA?: string | null;
};

const PAGINA = { w: 841.89, h: 595.28 };
const MARGEM = 32;
const CALHA = 32;
const COLUNA = (PAGINA.w - MARGEM * 2 - CALHA) / 2;
const TOPO = PAGINA.h - MARGEM;
const PRETO = rgb(0, 0, 0);
const CINZA = rgb(0.4, 0.4, 0.4);

const CORPO = 9.5;
const ENTRELINHA = 11.5;
const PAUTA = 17;
const LINHAS_JUSTIFICATIVA = 7;
// Altura reservada abaixo do relato: assinatura do comunicante, bloco do
// discente com as linhas minimas e as assinaturas de aluno e responsavel.
const RESERVA_ABAIXO = 62 + 18 + LINHAS_JUSTIFICATIVA * PAUTA + 40;

type Fontes = { normal: PDFFont; negrito: PDFFont };
type Opcoes = {
  size?: number;
  negrito?: boolean;
  centro?: boolean;
  dx?: number;
};

function dataBR(data: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia" }).format(
    data,
  );
}

// Cursor de escrita dentro de uma coluna.
function coluna(page: PDFPage, fontes: Fontes, x: number) {
  const c = {
    y: TOPO,
    texto(valor: string, opcoes: Opcoes = {}) {
      const size = opcoes.size ?? CORPO;
      const font = opcoes.negrito ? fontes.negrito : fontes.normal;
      const t = sanitizar(valor);
      const dx = opcoes.centro
        ? (COLUNA - font.widthOfTextAtSize(t, size)) / 2
        : (opcoes.dx ?? 0);
      page.drawText(t, { x: x + dx, y: c.y, size, font, color: PRETO });
    },
    linha(valor: string, opcoes: Opcoes & { avanco?: number } = {}) {
      c.texto(valor, opcoes);
      c.y -= opcoes.avanco ?? ENTRELINHA;
    },
    paragrafo(valor: string, negrito = false) {
      const font = negrito ? fontes.negrito : fontes.normal;
      for (const l of quebrarLinhas(valor, font, CORPO, COLUNA)) {
        c.linha(l, { negrito });
      }
    },
    traco(inicio = 0, largura = COLUNA, dy = 0) {
      page.drawLine({
        start: { x: x + inicio, y: c.y + dy },
        end: { x: x + inicio + largura, y: c.y + dy },
        thickness: 0.6,
        color: PRETO,
      });
    },
    separador() {
      page.drawLine({
        start: { x, y: c.y },
        end: { x: x + COLUNA, y: c.y },
        thickness: 0.6,
        color: CINZA,
        dashArray: [4, 4],
      });
      c.y -= 14;
    },
    assinatura(legenda: string[], inicio: number, largura: number) {
      const font = fontes.normal;
      c.traco(inicio, largura);
      let y = c.y - 10;
      for (const l of legenda) {
        const t = sanitizar(l);
        const w = font.widthOfTextAtSize(t, 8.5);
        page.drawText(t, {
          x: x + inicio + (largura - w) / 2,
          y,
          size: 8.5,
          font,
          color: PRETO,
        });
        y -= 10;
      }
    },
  };
  return c;
}

function colunaEsquerda(
  page: PDFPage,
  fontes: Fontes,
  d: DadosComunicacao,
  ano: number,
): string[] {
  const c = coluna(page, fontes, MARGEM);
  c.y -= 8;
  c.linha(`COMUNICAÇÃO Nº ${d.numeroProcesso ?? "____"}`, {
    negrito: true,
    avanco: 13,
  });
  c.linha(`Nº de ordem ______ do BICA ______/${ano}`, { avanco: 16 });
  for (const l of [
    "POLÍCIA MILITAR DA BAHIA",
    "INSTITUTO DE ENSINO E PESQUISA",
    "COORDENADORIA DOS COLÉGIOS DA POLÍCIA MILITAR",
    d.unidade.toUpperCase(),
    "CORPO DISCENTE / PELOTÃO DE ALUNOS",
  ]) {
    c.linha(l, { centro: true, size: 9 });
  }
  c.y -= 6;

  const comunicante = [d.comunicantePosto, d.comunicante]
    .filter(Boolean)
    .join(" ");
  c.paragrafo(`Do(a): ${comunicante.toUpperCase()}`);
  c.paragrafo(`Disciplinar: ${d.materia ?? ""}`);
  c.linha("Ao: CHEFE DO CORPO DE ALUNOS");
  c.linha("Assunto: Comunicação", { avanco: 15 });

  const relato = [
    `Comunico a V. Sª. que o(a) Al CPM ${d.aluno.toUpperCase()}`,
    d.matricula ? ` (mat. ${d.matricula})` : "",
    `, Série/Ano: ${d.serie || "______"}, Turma: ${d.turma || "____"}, na data ${dataBR(d.dataOcorrencia)}`,
    d.local ? `, local: ${d.local}` : "",
    `, praticou a transgressão disciplinar descrita no: ${d.transgressao ?? "________________________________"}.`,
    `\nRelato: ${d.descricao}`,
  ].join("");

  const linhas = quebrarLinhas(relato, fontes.normal, CORPO, COLUNA);
  const cabem = Math.max(
    3,
    Math.floor((c.y - MARGEM - RESERVA_ABAIXO) / ENTRELINHA),
  );
  const excede = linhas.length > cabem;
  const visiveis = excede ? linhas.slice(0, cabem - 1) : linhas;
  for (const l of visiveis) c.linha(l);
  if (excede) c.linha("(continua na folha seguinte)", { negrito: true });

  c.y -= 24;
  c.texto(`${d.cidade ? `${d.cidade}-BA` : "Data"} ____/____/${ano}`, {
    dx: COLUNA - 150,
  });
  c.assinatura(["COMUNICANTE"], 0, 190);
  c.y -= 24;
  c.separador();

  c.linha(`INFORMAÇÃO DO DISCENTE EM ____/____/${ano}`, {
    centro: true,
    negrito: true,
    avanco: PAUTA,
  });
  c.texto("Informo que:");
  c.traco(62, COLUNA - 62, -2);
  // Linhas pautadas ate o espaco das assinaturas, no rodape da coluna.
  const limite = MARGEM + 40;
  while (c.y - PAUTA >= limite) {
    c.y -= PAUTA;
    c.traco();
  }
  c.y = MARGEM + 12;
  c.assinatura(["ALUNO(A)"], 0, COLUNA / 2 - 12);
  c.assinatura(["RESPONSÁVEL (CIENTE)"], COLUNA / 2 + 12, COLUNA / 2 - 12);

  return excede ? linhas.slice(cabem - 1) : [];
}

function colunaDireita(
  page: PDFPage,
  fontes: Fontes,
  d: DadosComunicacao,
  ano: number,
) {
  const c = coluna(page, fontes, MARGEM + COLUNA + CALHA);
  const local = d.cidade ? `${d.cidade}-BA, ` : "";
  const data = `${local}____/____/______`;
  const linhaEmBranco = () => {
    c.y -= PAUTA;
    c.traco();
  };

  c.y -= 8;
  c.linha("ENQUADRAMENTO REGULAMENTAR", {
    centro: true,
    negrito: true,
    avanco: 15,
  });
  c.linha("Comportamento do discente: ______________   Grau/FAD: ___________");
  c.paragrafo(
    "Conduta subsumida: inc.(s) ___________ do parágrafo _____ do Art. 52. Atenuante(s): Inc. ______ do Art. 159. Agravante(s): Inc. ______ do Art. 160 do Regimento Escolar dos Colégios da Polícia Militar da Bahia.",
  );
  c.linha("Opinação:");
  c.linha("(   ) Arquivamento   (   ) Impedimento   (   ) Advertência   (   ) Repreensão");
  c.linha("(   ) Suspensão sem prejuízo das atividades escolares");
  c.linha("(   ) Suspensão com prejuízo das atividades escolares");
  c.texto("Obs:");
  c.traco(24, COLUNA - 24, -2);
  linhaEmBranco();
  linhaEmBranco();
  c.y -= 16;
  c.linha(data, { centro: true, avanco: 26 });
  c.assinatura(["ENCARREGADO DA APURAÇÃO"], (COLUNA - 220) / 2, 220);
  c.y -= 22;
  c.separador();

  c.linha("RESERVADO AO CHEFE DO CA", {
    centro: true,
    negrito: true,
    avanco: 17,
  });
  c.linha("(   ) CONCORDO     (   ) DISCORDO", { avanco: 4 });
  linhaEmBranco();
  linhaEmBranco();
  c.y -= 15;
  c.linha("(   ) Enquadre-se          (   ) Publique-se          (   ) Arquive-se", {
    avanco: 15,
  });
  c.linha(data, { centro: true, avanco: 28 });
  c.assinatura(
    d.chefeCA ? [d.chefeCA.toUpperCase(), "CHEFE DO CA"] : ["CHEFE DO CA"],
    (COLUNA - 260) / 2,
    260,
  );
  c.y -= d.chefeCA ? 32 : 22;
  c.separador();

  c.linha("NOTIFICAÇÃO DO RESPONSÁVEL", { centro: true, negrito: true });
  c.paragrafo(
    "Notificação referente à publicação do Boletim Interno do Corpo de Alunos e consequente punição escolar do fato comunicado neste formulário.",
    true,
  );
  c.y -= 12;
  c.linha("Assinatura do Responsável: ______________________________________", {
    avanco: 16,
  });
  const cidade = d.cidade ? `CPM/${d.cidade.toUpperCase()}(BA)` : "Data";
  c.linha(`${cidade}  ____/____/${ano}`, { centro: true });
}

function folhasDeContinuacao(
  doc: PDFDocument,
  fontes: Fontes,
  d: DadosComunicacao,
  linhas: string[],
) {
  let resto = linhas;
  while (resto.length > 0) {
    const page = doc.addPage([PAGINA.w, PAGINA.h]);
    const c = coluna(page, fontes, MARGEM);
    c.y -= 8;
    c.linha(
      `COMUNICAÇÃO Nº ${d.numeroProcesso ?? "____"} - continuação do relato`,
      { negrito: true, avanco: 14 },
    );
    c.linha(`Al CPM ${d.aluno.toUpperCase()}`, { avanco: 20 });
    const cabem = Math.floor((c.y - MARGEM) / ENTRELINHA);
    for (const l of resto.slice(0, cabem)) c.linha(l);
    resto = resto.slice(cabem);
  }
}

export async function renderizarComunicacoes(
  comunicacoes: DadosComunicacao[],
  agora: Date = new Date(),
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(
    comunicacoes.length === 1
      ? `Comunicação ${comunicacoes[0].numeroProcesso ?? ""}`.trim()
      : `Comunicações (${comunicacoes.length})`,
  );
  doc.setProducer("Sistema Disciplinar CPM");
  const fontes: Fontes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrito: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const ano = Number(dataBR(agora).slice(-4));

  for (const d of comunicacoes) {
    const page = doc.addPage([PAGINA.w, PAGINA.h]);
    const resto = colunaEsquerda(page, fontes, d, ano);
    colunaDireita(page, fontes, d, ano);
    folhasDeContinuacao(doc, fontes, d, resto);
  }
  return doc.save();
}
