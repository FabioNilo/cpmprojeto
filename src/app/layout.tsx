import type { Metadata, Viewport } from "next";

import { RegistrarAplicativo } from "@/components/layout/registrar-aplicativo";

import "./globals.css";

export const metadata: Metadata = {
  title: "Sistema Disciplinar CPM",
  description: "Acompanhamento disciplinar dos Colégios da Polícia Militar.",
  applicationName: "Disciplina CPM",
  appleWebApp: {
    capable: true,
    title: "Disciplina CPM",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icons/brasao-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/brasao-apple-180.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1b31",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <RegistrarAplicativo />
      </body>
    </html>
  );
}
