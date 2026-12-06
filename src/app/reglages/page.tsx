import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { SettingsView } from "@/components/settings/settings-view";

export const metadata: Metadata = {
  title: "Clés & réglages — 2AI",
  description:
    "Bring Your Own Key : saisissez votre clé FreeLLMAPI ou OpenRouter. Elle n'est jamais stockée côté serveur.",
};

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsView />
    </AppShell>
  );
}
