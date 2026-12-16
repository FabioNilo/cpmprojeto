"use client";

import { useEffect, useRef } from "react";

import { protegerCamposNoErro } from "./manter-campos-no-erro";

// Colocar dentro do <form>. O atributo data-erro e atualizado pelo React antes
// do reset do formulario (mesmo commit), por isso e lido do DOM e nao de state.
export function MarcadorErroFormulario({ erro }: { erro: boolean }) {
  const marcador = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const elemento = marcador.current;
    const form = elemento?.closest("form");
    if (!elemento || !form) return;
    return protegerCamposNoErro(form, () => elemento.dataset.erro === "true");
  }, []);

  return <span data-erro={erro} hidden ref={marcador} />;
}
