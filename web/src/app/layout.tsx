import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Landing Builder — La tua landing page, senza scrivere codice",
    template: "%s | Landing Builder",
  },
  description:
    "Crea la tua landing page con un percorso guidato, anteprima live e file gestiti sul tuo computer.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
