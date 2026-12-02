import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { MetricsView } from "@/components/metrics/metrics-view";

export const metadata: Metadata = {
  title: "Métriques — 2AI",
  description:
    "Tableau de bord des métriques d'usage : latence, p95, tokens consommés, coût estimé, quota et journal des requêtes exportable en CSV ou JSON.",
};

export const dynamic = "force-dynamic";

export default function MetricsPage() {
  return (
    <AppShell>
      <MetricsView />
    </AppShell>
  );
}
