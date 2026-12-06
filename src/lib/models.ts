export type Channel = "freellmapi" | "openrouter";

export type ModelDef = {
  id: string;
  name: string;
  vendor: string;
  channel: Channel;
  /** true = disponible sur le quota gratuit partagé (OpenRouter `:free`). */
  free: boolean;
  contextWindow: number;
  maxOutput: number;
  /** $ / million de tokens */
  promptPrice: number;
  completionPrice: number;
  /** Latence indicative observée, utilisée par le mode simulation. */
  refLatencyMs: number;
  tags: string[];
  blurb: string;
  color: string;
};

export const MODELS: ModelDef[] = [
  // ————————————————————————————— FreeLLMAPI (routeur local) —————————————————————————————
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    vendor: "Google (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 800000,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 650,
    tags: ["rapide", "économique", "long contexte"],
    blurb:
      "Modèle Google très réactif via FreeLLMAPI, idéal pour les réponses rapides et les tests en série.",
    color: "#6FD3E3",
  },
  {
    id: "gemini-flash",
    name: "Gemini Flash",
    vendor: "Google (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 1000000,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 950,
    tags: ["polyvalent", "rapide", "long contexte"],
    blurb:
      "Alias Gemini Flash toujours à jour sur FreeLLMAPI : bon équilibre entre vitesse, qualité et contexte long.",
    color: "#7FB2FF",
  },
  {
    id: "gemini-flash-lite",
    name: "Gemini Flash-Lite",
    vendor: "Google (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 1000000,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 600,
    tags: ["rapide", "léger"],
    blurb:
      "Variante Flash-Lite la plus rapide disponible sur le routeur FreeLLMAPI.",
    color: "#8FD6C0",
  },
  {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    vendor: "Google (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 838860,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1100,
    tags: ["raisonnement", "long contexte"],
    blurb:
      "Génération récente Gemini Flash sur FreeLLMAPI, performante sur le raisonnement et l'analyse.",
    color: "#5EA1FF",
  },
  {
    id: "claude-sonnet-4-5",
    name: "Claude Sonnet 4.5 (slot)",
    vendor: "FreeLLMAPI Router",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1300,
    tags: ["auto-routé", "code", "rédaction"],
    blurb:
      "Slot Sonnet de FreeLLMAPI : routé automatiquement vers le meilleur modèle gratuit disponible.",
    color: "#E8A33D",
  },
  {
    id: "claude-haiku-4-5",
    name: "Claude Haiku 4.5 (slot)",
    vendor: "FreeLLMAPI Router",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 800,
    tags: ["auto-routé", "rapide"],
    blurb:
      "Slot Haiku de FreeLLMAPI : privilégie les modèles gratuits les plus rapides.",
    color: "#F2C14E",
  },
  {
    id: "claude-opus-4-5",
    name: "Claude Opus 4.5 (slot)",
    vendor: "FreeLLMAPI Router",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1800,
    tags: ["auto-routé", "raisonnement"],
    blurb:
      "Slot Opus de FreeLLMAPI : sélectionne un grand modèle gratuit capable de raisonnement avancé.",
    color: "#E38FB2",
  },
  {
    id: "llama-3.3-70b",
    name: "Llama 3.3 70B (FreeLLMAPI)",
    vendor: "Meta (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1400,
    tags: ["polyvalent", "open source"],
    blurb:
      "Llama 3.3 70B servi via FreeLLMAPI (selon disponibilité des fournisseurs gratuits configurés).",
    color: "#E8A33D",
  },
  {
    id: "mistral-small-3.2-24b",
    name: "Mistral Small 3.2 24B (FreeLLMAPI)",
    vendor: "Mistral AI (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 900,
    tags: ["français", "rapide", "open source"],
    blurb:
      "Mistral Small 3.2 24B routé via FreeLLMAPI, très à l'aise en français.",
    color: "#FF9F6B",
  },
  {
    id: "qwen3.8-27b",
    name: "Qwen 3.8 27B",
    vendor: "Alibaba (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 209600,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1500,
    tags: ["code", "multilingue", "open source"],
    blurb:
      "Modèle Qwen 3.8 27B via FreeLLMAPI : solide en programmation et tâches multilingues.",
    color: "#B8A6FF",
  },
  {
    id: "gemma-4-31b",
    name: "Gemma 4 31B",
    vendor: "Google (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 209715,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1400,
    tags: ["open source", "polyvalent"],
    blurb:
      "Modèle ouvert Gemma 4 31B accessible gratuitement via le routeur FreeLLMAPI.",
    color: "#6FE3B1",
  },
  {
    id: "gpt-oss-120b",
    name: "GPT OSS 120B",
    vendor: "OpenAI OSS (FreeLLMAPI)",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1900,
    tags: ["raisonnement", "open source"],
    blurb:
      "Grand modèle ouvert 120B paramètres routé via FreeLLMAPI.",
    color: "#9BE36F",
  },
  {
    id: "auto",
    name: "Auto (FreeLLMAPI)",
    vendor: "FreeLLMAPI Router",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1500,
    tags: ["auto-routé", "failover"],
    blurb:
      "Routeur intelligent FreeLLMAPI qui choisit automatiquement le meilleur modèle disponible.",
    color: "#6FE3B1",
  },
  {
    id: "fusion",
    name: "Fusion (Panel + Juge)",
    vendor: "FreeLLMAPI Router",
    channel: "freellmapi",
    free: true,
    contextWindow: 104857,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 3500,
    tags: ["multi-modèles", "synthèse"],
    blurb:
      "Interroge plusieurs modèles en parallèle sur FreeLLMAPI puis synthétise la meilleure réponse.",
    color: "#E38FB2",
  },
  // ————————————————————————————— OpenRouter —————————————————————————————
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    name: "Llama 3.3 70B",
    vendor: "Meta",
    channel: "openrouter",
    free: false,
    contextWindow: 128000,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1500,
    tags: ["polyvalent", "open source"],
    blurb:
      "Le généraliste open source de référence : bon équilibre qualité / vitesse sur le raisonnement et la rédaction.",
    color: "#E8A33D",
  },
  {
    id: "deepseek/deepseek-r1:free",
    name: "DeepSeek R1",
    vendor: "DeepSeek",
    channel: "openrouter",
    free: true,
    contextWindow: 163840,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 3200,
    tags: ["raisonnement", "maths", "code"],
    blurb:
      "Modèle de raisonnement qui expose sa chaîne de pensée. Excellent en maths et algorithmique, plus lent.",
    color: "#6FE3B1",
  },
  {
    id: "google/gemini-2.0-flash-exp:free",
    name: "Gemini 2.0 Flash",
    vendor: "Google",
    channel: "openrouter",
    free: true,
    contextWindow: 1048576,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 900,
    tags: ["rapide", "long contexte"],
    blurb:
      "Contexte d'un million de tokens et latence très basse : idéal pour l'analyse de documents volumineux.",
    color: "#7FB2FF",
  },
  {
    id: "mistralai/mistral-small-3.2-24b-instruct:free",
    name: "Mistral Small 3.2",
    vendor: "Mistral AI",
    channel: "openrouter",
    free: true,
    contextWindow: 128000,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 800,
    tags: ["français", "rapide"],
    blurb:
      "Petit modèle très réactif, particulièrement à l'aise en français et sur les tâches d'extraction.",
    color: "#FF9F6B",
  },
  {
    id: "qwen/qwen-2.5-72b-instruct:free",
    name: "Qwen 2.5 72B",
    vendor: "Alibaba",
    channel: "openrouter",
    free: true,
    contextWindow: 131072,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1700,
    tags: ["multilingue", "code"],
    blurb:
      "Très bon en génération de code et sur les langues asiatiques ; souvent sous-coté face à Llama.",
    color: "#B8A6FF",
  },
  {
    id: "nousresearch/hermes-3-llama-3.1-405b:free",
    name: "Hermes 3 405B",
    vendor: "Nous Research",
    channel: "openrouter",
    free: true,
    contextWindow: 131072,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 4200,
    tags: ["créatif", "rôle", "open source"],
    blurb:
      "Le plus gros modèle gratuit accessible : 405B paramètres, style libre, peu censuré, latence élevée.",
    color: "#F2C14E",
  },
  {
    id: "microsoft/phi-4:free",
    name: "Phi-4",
    vendor: "Microsoft",
    channel: "openrouter",
    free: true,
    contextWindow: 16384,
    maxOutput: 2048,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 600,
    tags: ["léger", "rapide", "raisonnement"],
    blurb:
      "Petit modèle dense surprisant en raisonnement logique, parfait pour des tests à très basse latence.",
    color: "#8FD6C0",
  },
  {
    id: "nvidia/nemotron-70b-instruct:free",
    name: "Nemotron 70B",
    vendor: "NVIDIA",
    channel: "openrouter",
    free: true,
    contextWindow: 131072,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1400,
    tags: ["synthèse", "open source"],
    blurb:
      "Entraîné pour générer des données de qualité : très bon sur la reformulation et la synthèse structurée.",
    color: "#9BE36F",
  },
  {
    id: "google/gemini-2.5-flash-lite:free",
    name: "Gemini 2.5 Flash-Lite",
    vendor: "Google",
    channel: "openrouter",
    free: true,
    contextWindow: 1000000,
    maxOutput: 8192,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 700,
    tags: ["rapide", "économique"],
    blurb:
      "La variante la plus rapide de la gamme Gemini : débit élevé pour les chaînes de traitement en série.",
    color: "#6FD3E3",
  },
  {
    id: "arcee-ai/trinity-large-preview:free",
    name: "Trinity Large",
    vendor: "Arcee AI",
    channel: "openrouter",
    free: true,
    contextWindow: 131072,
    maxOutput: 4096,
    promptPrice: 0,
    completionPrice: 0,
    refLatencyMs: 1600,
    tags: ["agentique", "outils"],
    blurb:
      "Spécialisé dans les flux agentiques et l'appel d'outils : produit des sorties JSON très propres.",
    color: "#E38FB2",
  },
  // ————————————————————————————— Premium (BYOK) —————————————————————————————
  {
    id: "anthropic/claude-3.5-sonnet",
    name: "Claude 3.5 Sonnet",
    vendor: "Anthropic",
    channel: "openrouter",
    free: false,
    contextWindow: 200000,
    maxOutput: 8192,
    promptPrice: 3,
    completionPrice: 15,
    refLatencyMs: 2100,
    tags: ["rédaction", "code", "nuance"],
    blurb:
      "Références en qualité de rédaction et en refactoring de code. Style naturel, consignes longues bien suivies.",
    color: "#E8A33D",
  },
  {
    id: "anthropic/claude-3.5-haiku",
    name: "Claude 3.5 Haiku",
    vendor: "Anthropic",
    channel: "openrouter",
    free: false,
    contextWindow: 200000,
    maxOutput: 4096,
    promptPrice: 1,
    completionPrice: 5,
    refLatencyMs: 850,
    tags: ["rapide", "économique"],
    blurb:
      "Le rapport qualité/prix d'Anthropic : quasi instantané, suffisant pour la classification et l'extraction.",
    color: "#F2C14E",
  },
  {
    id: "openai/gpt-4o",
    name: "GPT-4o",
    vendor: "OpenAI",
    channel: "openrouter",
    free: false,
    contextWindow: 128000,
    maxOutput: 4096,
    promptPrice: 2.5,
    completionPrice: 10,
    refLatencyMs: 1900,
    tags: ["polyvalent", "multimodal"],
    blurb:
      "Le couteau suisse d'OpenAI : fiable sur presque tous les bancs d'essai, formatage JSON robuste.",
    color: "#6FE3B1",
  },
  {
    id: "openai/gpt-4o-mini",
    name: "GPT-4o mini",
    vendor: "OpenAI",
    channel: "openrouter",
    free: false,
    contextWindow: 128000,
    maxOutput: 4096,
    promptPrice: 0.15,
    completionPrice: 0.6,
    refLatencyMs: 950,
    tags: ["économique", "rapide"],
    blurb:
      "Coût quasi nul pour une qualité correcte : bon candidat par défaut pour les pipelines de test à grande échelle.",
    color: "#8FD6C0",
  },
  {
    id: "mistralai/mistral-large",
    name: "Mistral Large",
    vendor: "Mistral AI",
    channel: "openrouter",
    free: false,
    contextWindow: 128000,
    maxOutput: 4096,
    promptPrice: 2,
    completionPrice: 6,
    refLatencyMs: 1800,
    tags: ["français", "européen"],
    blurb:
      "Le fleuron européen, souverain et excellent en français soutenu comme en compréhension de documents.",
    color: "#FF9F6B",
  },
];

export const MODEL_MAP: Record<string, ModelDef> = Object.fromEntries(
  MODELS.map((m) => [m.id, m]),
);

export const FREE_MODELS = MODELS.filter((m) => m.free);
export const PREMIUM_MODELS = MODELS.filter((m) => !m.free);

export function getModel(id: string): ModelDef | undefined {
  return MODEL_MAP[id];
}

/** Clé d'environnement serveur attendue pour chaque canal. */
export const CHANNEL_ENV_KEY: Record<Channel, string> = {
  freellmapi: "FREELLMAPI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

export const CHANNEL_LABEL: Record<Channel, string> = {
  freellmapi: "FreeLLMAPI",
  openrouter: "OpenRouter",
};

export const VENDORS = Array.from(new Set(MODELS.map((m) => m.vendor))).sort();
export const ALL_TAGS = Array.from(new Set(MODELS.flatMap((m) => m.tags))).sort();
