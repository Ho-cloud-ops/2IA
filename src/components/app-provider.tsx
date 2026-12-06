"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Channel } from "@/lib/models";
import type { ChatMetrics } from "@/lib/client";

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  modelId: string;
  metrics?: ChatMetrics | null;
  error?: string | null;
  pending?: boolean;
  createdAt: number;
};

export type Thread = {
  id: string;
  title: string;
  modelId: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
};

export type Settings = {
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
};

export type ModelInfo = {
  id: string;
  name: string;
  vendor: string;
  channel: Channel;
  channelLabel: string;
  free: boolean;
  contextWindow: number;
  maxOutput: number;
  promptPrice: number;
  completionPrice: number;
  refLatencyMs: number;
  tags: string[];
  blurb: string;
  color: string;
  serverKey: boolean;
  ready: boolean;
  requiresByok: boolean;
};

export type Limits = {
  minute: { used: number; limit: number };
  day: { used: number; limit: number };
  globalFree: { used: number; limit: number };
} | null;

export type Toast = {
  id: string;
  kind: "info" | "success" | "error";
  title: string;
  detail?: string;
};

type AppContextValue = {
  clientId: string;
  models: ModelInfo[];
  modelsById: Record<string, ModelInfo>;
  channels: Record<Channel, boolean>;
  config: { perIpMinute: number; perIpDay: number; globalFreeDay: number; maxParallelCompare: number };
  limits: Limits;
  refreshCatalog: () => Promise<void>;
  settings: Settings;
  setSettings: (patch: Partial<Settings>) => void;
  apiKeys: Partial<Record<Channel, string>>;
  setApiKey: (channel: Channel, value: string) => void;
  clearKeys: () => void;
  hasKeyFor: (channel: Channel) => boolean;
  threads: Thread[];
  activeThreadId: string | null;
  activeThread: Thread | null;
  newThread: (modelId?: string) => string;
  selectThread: (id: string) => void;
  deleteThread: (id: string) => void;
  updateThread: (id: string, updater: (thread: Thread) => Thread) => void;
  selectedModelId: string;
  setSelectedModelId: (id: string) => void;
  toasts: Toast[];
  pushToast: (toast: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  ready: boolean;
};

const AppContext = createContext<AppContextValue | null>(null);

const LS_THREADS = "2ai:threads:v1";
const LS_SETTINGS = "2ai:settings:v1";
const LS_CLIENT = "2ai:client:v1";
const SS_KEYS = "2ai:byok:v1";

function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeClientId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem(LS_CLIENT);
  if (!id) {
    id = uid("cli");
    localStorage.setItem(LS_CLIENT, id);
  }
  return id;
}

const DEFAULT_MODEL_ID = "gemini-3.5-flash-lite";

const DEFAULT_SETTINGS: Settings = {
  temperature: 0.7,
  maxTokens: 1024,
  systemPrompt:
    "Tu es un assistant précis et concret. Tu réponds en français, tu structures tes réponses et tu signales tes incertitudes.",
};

function emptyThread(modelId: string): Thread {
  const now = Date.now();
  return {
    id: uid("thr"),
    title: "Nouvelle conversation",
    modelId,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [clientId, setClientId] = useState("");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [channels, setChannels] = useState<Record<Channel, boolean>>({
    freellmapi: false,
    openrouter: false,
  });
  const [config, setConfig] = useState<AppContextValue["config"]>({
    perIpMinute: 20,
    perIpDay: 240,
    globalFreeDay: 600,
    maxParallelCompare: 4,
  });
  const [limits, setLimits] = useState<Limits>(null);
  const [ready, setReady] = useState(false);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [apiKeys, setApiKeys] = useState<Partial<Record<Channel, string>>>({});
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [selectedModelId, setSelectedModelIdState] = useState<string>("");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [booted, setBooted] = useState(false);


  const pushToast = useCallback((toast: Omit<Toast, "id">) => {
    const id = uid("tst");
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/models", { cache: "no-store" });
      const json = await res.json();
      setModels(json.models ?? []);
      setChannels(json.channels ?? channels);
      setConfig(json.config ?? config);
      setLimits(json.limits ?? null);
    } catch {
      /* le catalogue statique reste utilisable */
    }
  }, [channels, config]);

  // Hydratation initiale : identifiant anonyme, préférences, fils, clés BYOK.
  // localStorage/sessionStorage sont des systèmes externes indisponibles au
  // rendu serveur : la synchronisation passe nécessairement par un effet.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const id = makeClientId();
    setClientId(id);

    let restored: Thread[] = [];
    try {
      const rawSettings = localStorage.getItem(LS_SETTINGS);
      if (rawSettings) setSettingsState({ ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) });
      const rawThreads = localStorage.getItem(LS_THREADS);
      if (rawThreads) {
        const parsed = JSON.parse(rawThreads) as Thread[];
        if (Array.isArray(parsed)) restored = parsed.filter((t) => t && t.id);
      }
      const rawKeys = sessionStorage.getItem(SS_KEYS);
      if (rawKeys) setApiKeys(JSON.parse(rawKeys));
    } catch {
      /* stockage indisponible */
    }

    if (restored.length) {
      setThreads(restored);
      setActiveThreadId(restored[0]!.id);
      setSelectedModelIdState(restored[0]!.modelId || DEFAULT_MODEL_ID);
    } else {
      const fallback = emptyThread(DEFAULT_MODEL_ID);
      setThreads([fallback]);
      setActiveThreadId(fallback.id);
      setSelectedModelIdState(DEFAULT_MODEL_ID);
    }

    setBooted(true);
    void refreshCatalog().finally(() => setReady(true));
  }, [refreshCatalog]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Filet de sécurité : toujours au moins une conversation disponible.
  useEffect(() => {
    if (!booted || threads.length) return;
    const fallback = emptyThread(selectedModelId || DEFAULT_MODEL_ID);
    /* eslint-disable react-hooks/set-state-in-effect */
    setThreads([fallback]);
    setActiveThreadId(fallback.id);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [booted, selectedModelId, threads.length]);

  // Rafraîchissement périodique des compteurs de quota.
  useEffect(() => {
    const timer = window.setInterval(() => void refreshCatalog(), 45_000);
    return () => window.clearInterval(timer);
  }, [refreshCatalog]);

  useEffect(() => {
    if (!booted) return;
    try {
      localStorage.setItem(LS_THREADS, JSON.stringify(threads.slice(0, 15)));
    } catch {
      /* quota de stockage */
    }
  }, [booted, threads]);

  useEffect(() => {
    if (!booted) return;
    try {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [booted, settings]);

  const setSettings = useCallback((patch: Partial<Settings>) => {
    setSettingsState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setApiKey = useCallback((channel: Channel, value: string) => {
    setApiKeys((prev) => {
      const next = { ...prev };
      if (value.trim()) next[channel] = value.trim();
      else delete next[channel];
      try {
        sessionStorage.setItem(SS_KEYS, JSON.stringify(next));
      } catch {
        /* mode privé */
      }
      return next;
    });
  }, []);

  const clearKeys = useCallback(() => {
    setApiKeys({});
    try {
      sessionStorage.removeItem(SS_KEYS);
    } catch {
      /* ignore */
    }
  }, []);

  const newThread = useCallback(
    (modelId?: string) => {
      const thread = emptyThread(modelId ?? selectedModelId ?? models[0]?.id ?? "");
      setThreads((prev) => [thread, ...prev].slice(0, 15));
      setActiveThreadId(thread.id);
      return thread.id;
    },
    [models, selectedModelId],
  );

  const selectThread = useCallback((id: string) => {
    setActiveThreadId(id);
    setThreads((prev) => {
      const found = prev.find((t) => t.id === id);
      if (found) setSelectedModelIdState(found.modelId);
      return prev;
    });
  }, []);

  const deleteThread = useCallback(
    (id: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (id === activeThreadId) {
          const fallback = next[0] ?? emptyThread(selectedModelId);
          if (!next.length) next.push(fallback);
          setActiveThreadId(fallback.id);
        }
        return next;
      });
    },
    [activeThreadId, selectedModelId],
  );

  const updateThread = useCallback((id: string, updater: (thread: Thread) => Thread) => {
    setThreads((prev) => prev.map((t) => (t.id === id ? updater(t) : t)));
  }, []);

  const setSelectedModelId = useCallback((id: string) => {
    setSelectedModelIdState(id);
    setActiveThreadId((current) => {
      setThreads((prev) =>
        prev.map((t) => (t.id === current ? { ...t, modelId: id, updatedAt: Date.now() } : t)),
      );
      return current;
    });
  }, []);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [activeThreadId, threads],
  );

  const modelsById = useMemo(
    () => Object.fromEntries(models.map((m) => [m.id, m])) as Record<string, ModelInfo>,
    [models],
  );

  const hasKeyFor = useCallback(
    (channel: Channel) => Boolean(apiKeys[channel]?.trim()) || channels[channel],
    [apiKeys, channels],
  );

  const value: AppContextValue = {
    clientId,
    models,
    modelsById,
    channels,
    config,
    limits,
    refreshCatalog,
    settings,
    setSettings,
    apiKeys,
    setApiKey,
    clearKeys,
    hasKeyFor,
    threads,
    activeThreadId,
    activeThread,
    newThread,
    selectThread,
    deleteThread,
    updateThread,
    selectedModelId,
    setSelectedModelId,
    toasts,
    pushToast,
    dismissToast,
    ready,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp doit être utilisé dans <AppProvider>");
  return ctx;
}
