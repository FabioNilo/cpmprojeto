import { expect, test } from "@playwright/test";

const BRASAO = "Brasão do Colégio da Polícia Militar, Ilhéus, Bahia";

test("icones do aplicativo sao servidos sem login", async ({ request }) => {
  const manifesto = await (await request.get("/manifest.webmanifest")).json();
  const caminhos = [
    ...manifesto.icons.map((icone: { src: string }) => icone.src),
    "/icons/brasao-apple-180.png",
    "/icons/brasao-login.webp",
    "/favicon.ico",
  ];
  for (const caminho of caminhos) {
    const resposta = await request.get(caminho, { maxRedirects: 0 });
    expect(resposta.status(), caminho).toBe(200);
    expect(resposta.headers()["content-type"], caminho).toMatch(/^image\//);
  }
});

test("login mostra o brasao e o botao Entrar cabe em 360x640", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/login");
  const brasao = page.getByRole("img", { name: BRASAO });
  await expect(brasao).toBeVisible();
  expect(
    await brasao.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeInViewport({
    ratio: 1,
  });
});
