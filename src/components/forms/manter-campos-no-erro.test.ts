import { describe, expect, it } from "vitest";

import { protegerCamposNoErro } from "./manter-campos-no-erro";

const resetar = (form: EventTarget) =>
  form.dispatchEvent(new Event("reset", { cancelable: true }));

describe("formulario mantem os campos quando o servidor devolve erro (item 1)", () => {
  it("cancela o reset so enquanto a resposta e de erro", () => {
    const form = new EventTarget();
    let erro = true;
    protegerCamposNoErro(form, () => erro);

    expect(resetar(form)).toBe(false); // cancelado
    erro = false;
    expect(resetar(form)).toBe(true); // sucesso: limpa normalmente
  });

  it("deixa de interferir depois de desmontado", () => {
    const form = new EventTarget();
    protegerCamposNoErro(form, () => true)();

    expect(resetar(form)).toBe(true);
  });
});
