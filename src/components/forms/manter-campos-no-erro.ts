// O React 19 limpa os campos nao controlados depois de toda action de
// formulario, inclusive quando o servidor devolve erro. O reset() nativo dispara
// um evento "reset" cancelavel: cancelando-o quando a resposta e de erro, o que
// a pessoa digitou continua na tela. Nada e gravado no aparelho.
export function protegerCamposNoErro(
  form: EventTarget,
  temErro: () => boolean,
): () => void {
  const aoResetar = (evento: Event) => {
    if (temErro()) evento.preventDefault();
  };
  form.addEventListener("reset", aoResetar);
  return () => form.removeEventListener("reset", aoResetar);
}
