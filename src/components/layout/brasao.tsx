import Image from "next/image";

// Brasao da entrada do sistema. A imagem e gerada por scripts/gerar-icones.mjs.
export function Brasao({ className }: { className: string }) {
  return (
    <Image
      alt="Brasão do Colégio da Polícia Militar, Ilhéus, Bahia"
      className={`drop-shadow-lg ${className}`}
      height={480}
      priority
      src="/icons/brasao-login.webp"
      unoptimized
      width={480}
    />
  );
}
