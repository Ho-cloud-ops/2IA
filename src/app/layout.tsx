import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppProvider } from "@/components/app-provider";

export const metadata: Metadata = {
  title: "2AI — Plateforme de test et de comparaison de modèles d'IA",
  description:
    "Testez, comparez et mesurez une dizaine de modèles de langage : chat, comparateur côte à côte, réglages avancés, métriques de latence, tokens et coût estimé. BYOK, aucune clé stockée.",
  applicationName: "2AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,700;12..96,800&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-ink-950 text-mist-100 antialiased">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
