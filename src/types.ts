export type ProviderId =
  | "google"
  | "openai"
  | "anthropic"
  | "xai"
  | "deepseek"
  | "mistral"
  | "groq"
  | "openrouter";

export type TargetTool = "auto" | "roblox" | "blender" | "both";

export type ReasoningLevel = "fast" | "balanced" | "deep";

export type AppView =
  | "skills"
  | "chat"
  | "docs"
  | "plugins"
  | "mcp"
  | "providers"
  | "assets"
  | "dashboard"
  | "settings";

export interface ModelOption {
  id: string;
  label: string;
  provider: ProviderId;
  description: string;
  supportsVision?: boolean;
  default?: boolean;
}

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  shortName: string;
  description: string;
  keyPrefix: string;
  docsUrl: string;
  placeholder: string;
  defaultModel: string;
  supportsVision: boolean;
  accent: string;
  models: ModelOption[];
}

export interface ProviderKeyConfig {
  apiKey: string;
  model: string;
  rememberLocal: boolean;
  connected?: boolean;
  verifiedAt?: number;
  lastError?: string;
}

export interface ImageAttachment {
  name: string;
  mime: string;
  data: string; // base64 without prefix
  previewUrl: string;
}

export type MediaKind = "image" | "video";

export interface MediaAttachment {
  id: string;
  kind: MediaKind;
  name: string;
  mime: string;
  size: number; // bytes
  data: string; // base64 without prefix
  previewUrl: string; // data URL or object URL for instant preview
}

export interface SavedMediaAttachment {
  id?: string;
  kind: MediaKind;
  name: string;
  mime: string;
  size?: number;
  previewUrl: string;
  ephemeral?: boolean; // true when large media wasn't persisted to localStorage
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  provider?: ProviderId;
  model?: string;
  target?: TargetTool;
  image?: {
    name: string;
    mime: string;
    previewUrl: string;
  };
  attachments?: SavedMediaAttachment[];
  error?: boolean;
}

export interface ChatThread {
  id: string;
  projectId: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  target: TargetTool;
}

export interface ProjectFolder {
  id: string;
  name: string;
  expanded: boolean;
  createdAt: number;
}

export interface DailyUsage {
  date: string; // YYYY-MM-DD
  messages: number;
  scripts: number;
  robloxCalls: number;
  blenderCalls: number;
}

export interface BridgeCommandLog {
  id: number;
  bridge: "roblox" | "blender";
  tool: string;
  label: string;
  status: "queued" | "ok" | "error";
  output?: string;
  createdAt: number;
}

export interface RobloxPlaceContext {
  placeName: string;
  scriptCount: number;
  workspaceCount: number;
  errorCount: number;
  selection: string[];
  recentErrors: string[];
  tree: string;
  syncedAt: number;
}

export interface BridgeStatus {
  roblox: {
    connected: boolean;
    lastPollAgoMs: number | null;
    queuedCount: number;
    pluginVersion?: string | null;
    pluginHash?: string | null;
    latestVersion?: string | null;
    latestHash?: string | null;
    updateAvailable?: boolean;
  };
  blender: {
    connected: boolean;
    lastPollAgoMs: number | null;
    queuedCount: number;
  };
  robloxContext?: RobloxPlaceContext | null;
  history: BridgeCommandLog[];
}

export interface AppSettings {
  beginnerFriendly: boolean;
  includeUndoNotes: boolean;
  defaultTarget: TargetTool;
  defaultReasoning: ReasoningLevel;
  customSystemPrompt: string;
}

export type McpServerId = "forgegui" | "roblox" | "blender";

export interface McpServerConfig {
  enabled: boolean;
  endpointUrl: string;
  apiKey: string;
  rememberKey: boolean;
  lastStatus?: "ok" | "error" | null;
  lastMessage?: string;
  lastCheckedAt?: number;
  toolsCount?: number;
}

export interface CreditWallet {
  credits: number;
  redeemedCodes: string[];
  unlimitedUnlocked?: boolean;
  deviceTag?: string;
  totalSpent?: number;
}

export interface CrateSummary {
  id: string;
  title: string;
  minCredits: number;
  maxCredits: number;
  maxClaims: number;
  claimedCount: number;
  remaining: number;
  closed: boolean;
  createdAt: number;
  alreadyClaimed?: boolean;
  yourCode?: string | null;
  yourCredits?: number | null;
  yourRedeemed?: boolean;
}

export interface CrateClaimResult {
  ok: boolean;
  code: string;
  credits: number;
  remaining: number;
  maxClaims: number;
  crateTitle: string;
  redeemed: boolean;
}

export interface AppUpdateNotice {
  id: string;
  version: string;
  title: string;
  notes: string;
  forceRefresh: boolean;
  robloxPluginPushed: boolean;
  createdAt: number;
}



