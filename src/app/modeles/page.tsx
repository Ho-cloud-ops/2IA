import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { ModelsView } from "@/components/models/models-view";

export const metadata: Metadata = {
  title: "Catalogue de modèles — 2AI",
  description:
    "Catalogue des modèles accessibles via FreeLLMAPI et OpenRouter avec tarifs, fenêtres de contexte et caractéristiques.",
};

export const dynamic = "force-dynamic";

export default function ModelsPage() {
  return (
    <AppShell>
      <ModelsView />
    </AppShell>
  );
}
