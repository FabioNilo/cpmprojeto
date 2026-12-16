import { expect, test, type Page } from "@playwright/test";

// Requer banco com o seed (conta admin de exemplo).
test.use({ viewport: { width: 412, height: 915 } });

async function entrar(page: Page) {
  await page.goto("/login");
  await page.locator('input[name="identifier"]').fill("admin");
  await page.locator('input[name="password"]').fill("Admin@12345");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test("item 1 e 3: erro do servidor nao apaga a comunicacao digitada", async ({
  page,
}) => {
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  await entrar(page);
  await page.goto("/disciplina/ocorrencias/nova");

  const data = page.locator('input[name="dataOcorrencia"]');
  await expect(data).toHaveValue(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  await data.fill("2026-12-01T07:30");
  await page.locator('select[name="tipo"]').selectOption("ATRASO_ESCOLAR");
  await page.locator('input[name="local"]').fill("Portao");
  await page.locator('input[name="materia"]').fill("Historia");
  await page.locator('input[name="sigiloso"]').check();
  await page.locator('textarea[name="descricao"]').fill("curta");
  await page.getByRole("button", { name: "Registrar comunicação" }).click();

  await expect(page.getByText("Confira os dados")).toBeVisible();
  await expect(data).toHaveValue("2026-12-01T07:30");
  await expect(page.locator('select[name="tipo"]')).toHaveValue("ATRASO_ESCOLAR");
  await expect(page.locator('input[name="local"]')).toHaveValue("Portao");
  await expect(page.locator('input[name="materia"]')).toHaveValue("Historia");
  await expect(page.locator('input[name="sigiloso"]')).toBeChecked();
  await expect(page.locator('textarea[name="descricao"]')).toHaveValue("curta");
  expect(erros.filter((e) => /hydrat/i.test(e))).toEqual([]);
});

test("item 1: login recusado mantem o usuario digitado", async ({ page }) => {
  // Identificador novo a cada execucao: o bloqueio por tentativas conta por nome.
  const usuario = `recusado.${Date.now()}`;
  await page.goto("/login");
  await page.locator('input[name="identifier"]').fill(usuario);
  await page.locator('input[name="password"]').fill("SenhaErrada@1");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByText("CPF/usuário ou senha inválidos.")).toBeVisible();
  await expect(page.locator('input[name="identifier"]')).toHaveValue(usuario);
});

test("item 2: buscar sem filtro orienta e Enter nao envia o formulario", async ({
  page,
}) => {
  await entrar(page);
  await page.goto("/disciplina/ocorrencias/nova");
  await expect(page.locator('input[name="dataOcorrencia"]')).not.toHaveValue("");

  await page.getByRole("button", { name: "Buscar alunos" }).click();
  await expect(page.getByText("Escolha uma turma ou sala")).toBeVisible();

  await page.locator('textarea[name="descricao"]').fill("Descricao completa aqui");
  await page.getByPlaceholder("opcional").fill("zzzz-ninguem");
  await page.getByPlaceholder("opcional").press("Enter");
  await expect(page.getByText("Nenhum aluno para esse filtro.")).toBeVisible();
  await expect(page.getByText("Confira os dados")).toHaveCount(0);
});

test("item 5: filtros da auditoria recolhidos no celular", async ({ page }) => {
  await entrar(page);
  await page.goto("/auditoria");
  const usuario = page.locator('select[name="usuarioId"]');
  await expect(usuario).toBeHidden();
  await page.locator('label[for="mostrar-filtros"]').click();
  await expect(usuario).toBeVisible();

  await usuario.selectOption({ index: 1 });
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/usuarioId=/);
  await expect(usuario).toBeVisible(); // filtro ativo: ja abre

  await page.getByRole("link", { name: "Limpar" }).click();
  await expect(page).toHaveURL(/\/auditoria$/);
  await expect(usuario).toBeHidden();

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(usuario).toBeVisible();
});

test("item 1: depois de um erro, o sucesso volta a limpar o formulario", async ({
  page,
}) => {
  await entrar(page);
  await page.goto("/anos-letivos");
  const ano = page.locator('input[name="ano"]');
  const padrao = await ano.inputValue();
  const criar = page.getByRole("button", { name: "Abrir ano letivo" });

  // Ano repetido ou invalido: erro, o digitado fica.
  await ano.fill("1800");
  await criar.click();
  await expect(page.getByText("Informe um ano letivo valido.")).toBeVisible();
  await expect(criar).toBeEnabled();
  await expect(ano).toHaveValue("1800");

  // Ano novo e valido: sucesso, o campo volta ao padrao.
  const novo = String(2040 + (Date.now() % 50));
  await ano.fill(novo);
  await criar.click();
  await expect(ano).toHaveValue(padrao);
});
