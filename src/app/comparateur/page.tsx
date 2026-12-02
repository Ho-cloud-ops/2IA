import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { CompareView } from "@/components/compare/compare-view";

export const metadata: Metadata = {
  title: "Comparateur — 2AI",
  description:
    "Envoyez un même prompt à plusieurs modèles de langage et comparez les réponses côte à côte : latence, tokens, coût estimé.",
};

export const dynamic = "force-dynamic";

export default function ComparePage() {
  return (
    <AppShell>
      <CompareView />
    </AppShell>
  );
}
