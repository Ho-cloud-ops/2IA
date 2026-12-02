import type { Metadata } from "next";
import { AppShell } from "@/components/shell/app-shell";
import { ChatView } from "@/components/chat/chat-view";
import { StatusBand } from "@/components/chat/status-band";

export const metadata: Metadata = {
  title: "Chat IA — 2AI",
  description:
    "Conversez avec un modèle de langage sélectionné, mesurez la latence, les tokens et le coût estimé de chaque réponse.",
};

export const dynamic = "force-dynamic";

export default function ChatPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-5xl">
        <StatusBand />
      </div>
      <ChatView />
    </AppShell>
  );
}
