import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { LibraryView } from "@/components/library/library-view";

export const metadata: Metadata = {
  title: "Bibliothèque de prompts — 2AI",
  description:
    "Enregistrez et réutilisez vos prompts de référence pour comparer les modèles sur des entrées strictement identiques.",
};

export const dynamic = "force-dynamic";

export default function LibraryPage() {
  return (
    <AppShell>
      <LibraryView />
    </AppShell>
  );
}
