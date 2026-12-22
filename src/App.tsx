import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Box,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Folder,
  FolderPlus,
  Gamepad2,
  Gift,
  Home,
  KeyRound,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  RefreshCw,
  Rocket,
  Settings,
  Sparkles,
  SquarePen,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import type {
  AppSettings,
  AppUpdateNotice,
  AppView,
  BridgeStatus,
  ChatMessage,
  ChatThread,
  CreditWallet,
  DailyUsage,
  MediaAttachment,
  McpServerConfig,
  McpServerId,
  ProjectFolder,
  ProviderId,
  ProviderKeyConfig,
  ReasoningLevel,
  TargetTool,
} from "./types.ts";
import {
  BLENDER_PRESET_SCRIPT,
  PROVIDER_MAP,
  PROVIDERS,
  ROBLOX_PRESET_SCRIPT,
} from "./data/providers.ts";
import { isOwnerEmail, REASONING_CREDIT_COST } from "./data/promoCodes.ts";
import {
  buildSystemPrompt,
  DEFAULT_PROJECTS,
  DEFAULT_SETTINGS,
  loadChats,
  loadMcpConfigs,
  loadProjects,
  loadRememberedKeys,
  loadSelection,
  loadSettings,
  loadUsage,
  loadWallet,
  saveChats,
  saveMcpConfigs,
  saveProjects,
  saveRememberedKeys,
  saveSelection,
  saveSettings,
  saveUsage,
  saveWallet,
  todayKey,
} from "./utils/storage.ts";
import { ChatWorkspace } from "./components/ChatWorkspace.tsx";
import { ProvidersView } from "./components/ProvidersView.tsx";
import { PluginsView } from "./components/PluginsView.tsx";
import { AssetStudioView } from "./components/AssetStudioView.tsx";
import { DashboardView, SettingsView } from "./components/DashboardSettingsViews.tsx";
import { OfflineIndicator } from "./components/PWAControls.tsx";
import { GoogleDocsView, type DocDraftSeed } from "./components/GoogleDocsView.tsx";
import { MCPView } from "./components/MCPView.tsx";
import { PromoCodesModal } from "./components/PromoCodesModal.tsx";
import { CrateClaimModal } from "./components/CrateClaimModal.tsx";
import { PushUpdateModal } from "./components/PushUpdateModal.tsx";
import { AuthModal } from "./components/AuthModal.tsx";
import { ShowcaseView } from "./components/ShowcaseView.tsx";
import {
  getCurrentIdToken,
  googleSignOut,
  ownerGoogleSignIn,
  subscribeAuthUser,
} from "./utils/googleDocsAuth.ts";
import { getHardwareIdHash } from "./utils/hardwareId.ts";

function uid(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

interface ToastState {
  message: string;
  type: "info" | "success" | "error";
}

export default function App() {
  const [view, setView] = useState<AppView>("skills");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [projects, setProjects] = useState<ProjectFolder[]>(() => loadProjects());
  const [chats, setChats] = useState<ChatThread[]>(() => loadChats());
  const [openTabIds, setOpenTabIds] = useState<string[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [mcpConfigs, setMcpConfigs] = useState<Record<McpServerId, McpServerConfig>>(() =>
    loadMcpConfigs()
  );
  const [usage, setUsage] = useState<Record<string, DailyUsage>>(() => loadUsage());
  const [providerConfigs, setProviderConfigs] = useState<
    Partial<Record<ProviderId, ProviderKeyConfig>>
  >(() => loadRememberedKeys());
  const [selection, setSelection] = useState<{ provider: ProviderId; model: string }>(() =>
    loadSelection()
  );
  const [reasoning, setReasoning] = useState<ReasoningLevel>(
    () => loadSettings().defaultReasoning
  );
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState(false);
  const [sending, setSending] = useState(false);
  const [addingProject, setAddingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [wallet, setWallet] = useState<CreditWallet>(() => loadWallet());
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoTab, setPromoTab] = useState<"redeem" | "crates">("redeem");
  const [pushUpdateOpen, setPushUpdateOpen] = useState(false);
  const [latestUpdate, setLatestUpdate] = useState<AppUpdateNotice | null>(null);
  const [dismissedUpdateId, setDismissedUpdateId] = useState<string | null>(() => {
    try {
      return localStorage.getItem("snowpilot.dismissedUpdate.v1");
    } catch {
      return null;
    }
  });
  const [activeCrateId, setActiveCrateId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const raw = new URLSearchParams(window.location.search).get("crate") || "";
    const upper = raw.trim().toUpperCase();
    return /^CR-[A-Z0-9]{6,10}$/.test(upper) ? upper : null;
  });
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [signedInName, setSignedInName] = useState<string | null>(null);
  const [signedInPhoto, setSignedInPhoto] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [docDraftSeed, setDocDraftSeed] = useState<DocDraftSeed | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>({
    roblox: { connected: false, lastPollAgoMs: null, queuedCount: 0 },
    blender: { connected: false, lastPollAgoMs: null, queuedCount: 0 },
    history: [],
  });

  const notify = useCallback((message: string, type: "info" | "success" | "error" = "info") => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist workspace state
  useEffect(() => saveProjects(projects), [projects]);
  useEffect(() => saveChats(chats), [chats]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveMcpConfigs(mcpConfigs), [mcpConfigs]);
  useEffect(() => saveUsage(usage), [usage]);
  useEffect(() => saveWallet(wallet), [wallet]);
  useEffect(() => saveRememberedKeys(providerConfigs), [providerConfigs]);
  useEffect(() => saveSelection(selection), [selection]);

  const applyServerWallet = useCallback((raw: Partial<CreditWallet> | null | undefined) => {
    if (!raw || typeof raw.credits !== "number") return;
    setWallet({
      credits: Math.max(0, Math.floor(raw.credits)),
      redeemedCodes: Array.isArray(raw.redeemedCodes)
        ? raw.redeemedCodes.filter((c): c is string => typeof c === "string")
        : [],
      unlimitedUnlocked: Boolean(raw.unlimitedUnlocked),
      deviceTag: typeof raw.deviceTag === "string" ? raw.deviceTag : undefined,
      totalSpent: typeof raw.totalSpent === "number" ? raw.totalSpent : undefined,
    });
  }, []);

  const syncWalletFromServer = useCallback(async () => {
    try {
      const [hwHash, idToken] = await Promise.all([getHardwareIdHash(), getCurrentIdToken()]);
      const resp = await fetch("/api/wallet", {
        headers: {
          ...(hwHash ? { "x-device-hash": hwHash } : {}),
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
      });
      if (!resp.ok) return;
      const json = await resp.json();
      if (json?.wallet) applyServerWallet(json.wallet);
    } catch {
      // keep cached allowance if offline
    }
  }, [applyServerWallet]);

  useEffect(() => {
    return subscribeAuthUser((user) => {
      setSignedInEmail(user?.email || null);
      setSignedInName(user?.displayName || null);
      setSignedInPhoto(user?.photoURL || null);
      syncWalletFromServer();
    });
  }, [syncWalletFromServer]);

  useEffect(() => {
    syncWalletFromServer();
  }, [syncWalletFromServer]);

  const fetchLatestUpdate = useCallback(async () => {
    try {
      const resp = await fetch("/api/updates");
      if (!resp.ok) return;
      const json = await resp.json();
      setLatestUpdate(json?.latest || null);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    fetchLatestUpdate();
    const timer = setInterval(fetchLatestUpdate, 30000);
    return () => clearInterval(timer);
  }, [fetchLatestUpdate]);

  const isOwnerFree = isOwnerEmail(signedInEmail);
  const hasUnlimited = isOwnerFree || Boolean(wallet.unlimitedUnlocked);

  // Load initial server config & poll bridge status
  const refreshBridgeStatus = useCallback(async () => {
    try {
      const resp = await fetch("/api/bridge/status");
      if (resp.ok) {
        const data = (await resp.json()) as BridgeStatus;
        setBridgeStatus(data);
      }
    } catch {
      // ignore transient poll failures
    }
  }, []);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg && typeof cfg.serverGeminiConfigured === "boolean") {
          setServerGeminiConfigured(cfg.serverGeminiConfigured);
        }
      })
      .catch(() => {});

    refreshBridgeStatus();
    const interval = setInterval(refreshBridgeStatus, 4000);
    return () => clearInterval(interval);
  }, [refreshBridgeStatus]);

  // Initialize one clean empty tab on first launch
  useEffect(() => {
    if (activeChatId && chats.some((c) => c.id === activeChatId)) return;
    if (chats.length > 0) {
      setActiveChatId(chats[0].id);
      setOpenTabIds((prev) => (prev.length ? prev : [chats[0].id]));
    } else {
      const first: ChatThread = {
        id: uid("chat"),
        projectId: projects[0]?.id || "proj-default",
        title: "New Chat",
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        target: settings.defaultTarget,
      };
      setChats([first]);
      setActiveChatId(first.id);
      setOpenTabIds([first.id]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  const connectedCount = useMemo(() => {
    return PROVIDERS.filter((p) => {
      const hasKey = Boolean(providerConfigs[p.id]?.apiKey?.trim());
      return hasKey || (p.id === "google" && serverGeminiConfigured);
    }).length;
  }, [providerConfigs, serverGeminiConfigured]);

  const todayMessages = usage[todayKey()]?.messages || 0;

  const createNewChat = useCallback(
    (projectId?: string, target?: TargetTool) => {
      const thread: ChatThread = {
        id: uid("chat"),
        projectId: projectId || projects[0]?.id || "proj-default",
        title: "New Chat",
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        target: target || settings.defaultTarget,
      };
      setChats((prev) => [thread, ...prev]);
      setActiveChatId(thread.id);
      setOpenTabIds((prev) => (prev.includes(thread.id) ? prev : [...prev.slice(-5), thread.id]));
      setView("chat");
      return thread;
    },
    [projects, settings.defaultTarget]
  );

  const openChat = (chatId: string) => {
    setActiveChatId(chatId);
    setOpenTabIds((prev) => (prev.includes(chatId) ? prev : [...prev.slice(-5), chatId]));
    setView("chat");
  };

  const closeTab = (chatId: string) => {
    const nextTabs = openTabIds.filter((id) => id !== chatId);
    setOpenTabIds(nextTabs);
    if (activeChatId === chatId) {
      setActiveChatId(nextTabs[nextTabs.length - 1] || null);
    }
  };

  const deleteChat = (chatId: string) => {
    const remaining = chats.filter((c) => c.id !== chatId);
    setChats(remaining);
    const nextTabs = openTabIds.filter((id) => id !== chatId);
    setOpenTabIds(nextTabs);
    if (activeChatId === chatId) {
      if (nextTabs.length > 0) {
        setActiveChatId(nextTabs[nextTabs.length - 1]);
      } else if (remaining.length > 0) {
        setActiveChatId(remaining[0].id);
        setOpenTabIds([remaining[0].id]);
      } else {
        setActiveChatId(null);
      }
    }
  };

  const createProject = () => {
    const name = newProjectName.trim();
    if (!name) {
      setAddingProject(false);
      return;
    }
    const proj: ProjectFolder = {
      id: uid("proj"),
      name,
      expanded: true,
      createdAt: Date.now(),
    };
    setProjects((prev) => [...prev, proj]);
    setNewProjectName("");
    setAddingProject(false);
    notify(`Created project "${name}".`, "success");
  };

  const bumpUsage = (field: "messages" | "scripts" | "robloxCalls" | "blenderCalls", count = 1) => {
    const k = todayKey();
    setUsage((prev) => {
      const existing = prev[k] || {
        date: k,
        messages: 0,
        scripts: 0,
        robloxCalls: 0,
        blenderCalls: 0,
      };
      return {
        ...prev,
        [k]: { ...existing, [field]: existing[field] + count },
      };
    });
  };

  const handleRedeemPromo = useCallback((code: string, credits: number, unlimited?: boolean) => {
    setWallet((prev) => {
      if (prev.redeemedCodes.includes(code)) return prev;
      return {
        credits: prev.credits + credits,
        redeemedCodes: [...prev.redeemedCodes, code],
        unlimitedUnlocked: Boolean(prev.unlimitedUnlocked || unlimited),
      };
    });
  }, []);

  const sendMessage = useCallback(
    async (
      text: string,
      attachments?: MediaAttachment[],
      overrideTarget?: TargetTool,
      targetChat?: ChatThread
    ) => {
      const cost = REASONING_CREDIT_COST[reasoning] || 1;
      if (!hasUnlimited && wallet.credits < cost) {
        notify(
          `Out of AI credits (${wallet.credits} left, need ${cost}). Redeem a code or claim a Discord crate drop to continue.`,
          "error"
        );
        setPromoTab("redeem");
        setPromoOpen(true);
        return;
      }

      let chat = targetChat || activeChat;
      if (!chat) {
        chat = createNewChat(undefined, overrideTarget);
      }
      const chatId = chat.id;
      const effectiveTarget = overrideTarget || chat.target || settings.defaultTarget;

      const userMsg: ChatMessage = {
        id: uid("msg"),
        role: "user",
        content: text,
        createdAt: Date.now(),
        target: effectiveTarget,
        ...(attachments && attachments.length > 0
          ? {
              attachments: attachments.map((a) => ({
                id: a.id,
                kind: a.kind,
                name: a.name,
                mime: a.mime,
                size: a.size,
                previewUrl: a.previewUrl,
              })),
            }
          : {}),
      };

      const nextTitle =
        chat.messages.length === 0
          ? text.slice(0, 32).trim() + (text.length > 32 ? "…" : "")
          : chat.title;

      const updatedHistory = [...chat.messages, userMsg];
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId
            ? {
                ...c,
                title: nextTitle,
                target: effectiveTarget,
                messages: updatedHistory,
                updatedAt: Date.now(),
              }
            : c
        )
      );

      setSending(true);
      bumpUsage("messages", 1);

      try {
        const provider = selection.provider;
        const model = selection.model || PROVIDER_MAP[provider].defaultModel;
        const personalKey = providerConfigs[provider]?.apiKey?.trim() || "";

        const [hwHash, idToken] = await Promise.all([getHardwareIdHash(), getCurrentIdToken()]);

        const resp = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(personalKey ? { "x-provider-key": personalKey } : {}),
            ...(hwHash ? { "x-device-hash": hwHash } : {}),
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            provider,
            model,
            reasoning,
            system: buildSystemPrompt(settings, effectiveTarget, mcpConfigs),
            messages: updatedHistory
              .filter((m) => !m.error)
              .map((m) => ({ role: m.role, content: m.content })),
            ...(attachments && attachments.length > 0
              ? {
                  attachments: attachments.map((a) => ({
                    kind: a.kind,
                    mime: a.mime,
                    data: a.data,
                    name: a.name,
                  })),
                }
              : {}),
          }),
        });

        const json = await resp.json();
        if (json?.wallet) applyServerWallet(json.wallet);

        if (resp.status === 402 || json?.outOfCredits) {
          setPromoTab("redeem");
          setPromoOpen(true);
          throw new Error(
            json?.error ||
              "Out of shared device allowance. Redeem a code or claim a Discord crate drop to continue."
          );
        }

        if (!resp.ok || json.error) {
          throw new Error(json.error || `AI request failed (${resp.status}).`);
        }

        const replyText = String(json.text || "");
        const scriptBlocks = (replyText.match(/```(?:lua|luau|python|py|bpy)/gi) || []).length;
        if (scriptBlocks > 0) bumpUsage("scripts", scriptBlocks);

        const aiMsg: ChatMessage = {
          id: uid("msg"),
          role: "assistant",
          content: replyText,
          createdAt: Date.now(),
          provider,
          model,
        };

        if (!json?.wallet && !hasUnlimited) {
          setWallet((prev) => ({
            ...prev,
            credits: Math.max(0, prev.credits - cost),
          }));
        }

        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? { ...c, messages: [...c.messages, aiMsg], updatedAt: Date.now() }
              : c
          )
        );
      } catch (err: any) {
        const errMsg: ChatMessage = {
          id: uid("msg"),
          role: "assistant",
          content: String(err?.message || "Something went wrong reaching the AI provider."),
          createdAt: Date.now(),
          provider: selection.provider,
          model: selection.model,
          error: true,
        };
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? { ...c, messages: [...c.messages, errMsg], updatedAt: Date.now() }
              : c
          )
        );
      } finally {
        setSending(false);
      }
    },
    [activeChat, applyServerWallet, createNewChat, hasUnlimited, mcpConfigs, notify, providerConfigs, reasoning, selection, settings, wallet.credits]
  );

  const retryLast = () => {
    if (!activeChat) return;
    let lastUserIdx = -1;
    for (let i = activeChat.messages.length - 1; i >= 0; i--) {
      if (activeChat.messages[i].role === "user") {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const lastUser = activeChat.messages[lastUserIdx];
    const priorHistory = activeChat.messages.slice(0, lastUserIdx);
    const updatedChat = { ...activeChat, messages: priorHistory };
    setChats((prev) => prev.map((c) => (c.id === activeChat.id ? updatedChat : c)));
    sendMessage(lastUser.content, undefined, lastUser.target, updatedChat);
  };

  const handleUpdateProviderConfig = useCallback(
    (provider: ProviderId, config: ProviderKeyConfig | null) => {
      setProviderConfigs((prev) => {
        const next = { ...prev };
        if (config === null) {
          delete next[provider];
        } else {
          next[provider] = config;
        }
        return next;
      });
    },
    []
  );

  const sendToRobloxBridge = async (
    tool: string,
    payload: Record<string, unknown>,
    label: string
  ) => {
    try {
      const resp = await fetch("/api/bridge/roblox/command", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tool, label, ...payload }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) throw new Error(json.error || "Could not send to Studio.");
      bumpUsage("robloxCalls", 1);
      refreshBridgeStatus();
      notify(json.message, json.connected ? "success" : "info");
    } catch (err: any) {
      notify(String(err?.message || "Studio bridge error."), "error");
    }
  };

  const sendToBlenderBridge = async (
    tool: string,
    payload: Record<string, unknown>,
    label: string
  ) => {
    try {
      const resp = await fetch("/api/bridge/blender/command", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tool, label, ...payload }),
      });
      const json = await resp.json();
      if (!resp.ok || json.error) throw new Error(json.error || "Could not send to Blender.");
      bumpUsage("blenderCalls", 1);
      refreshBridgeStatus();
      notify(json.message, json.connected ? "success" : "info");
    } catch (err: any) {
      notify(String(err?.message || "Blender bridge error."), "error");
    }
  };

  const handleExportWorkspace = () => {
    const blob = new Blob([JSON.stringify({ projects, chats, settings, usage }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `snowpilot-backup-${todayKey()}.json`;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    notify("Exported workspace backup.", "success");
  };

  const handleResetWorkspace = () => {
    setProjects(DEFAULT_PROJECTS);
    const fresh: ChatThread = {
      id: uid("chat"),
      projectId: DEFAULT_PROJECTS[0].id,
      title: "New Chat",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      target: settings.defaultTarget,
    };
    setChats([fresh]);
    setActiveChatId(fresh.id);
    setOpenTabIds([fresh.id]);
    setSettings(DEFAULT_SETTINGS);
    setUsage({});
    notify("Workspace reset.", "info");
  };

  const openTabs = openTabIds
    .map((id) => chats.find((c) => c.id === id))
    .filter((c): c is ChatThread => Boolean(c));

  const railItems: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: "skills", label: "Skills Showcase", icon: <Sparkles className="h-[18px] w-[18px]" /> },
    { id: "chat", label: "Workspace", icon: <Home className="h-[18px] w-[18px]" /> },
    { id: "docs", label: "Google Docs", icon: <FileText className="h-[18px] w-[18px]" /> },
    { id: "assets", label: "3D Studio", icon: <Box className="h-[18px] w-[18px]" /> },
    { id: "plugins", label: "Plugins", icon: <Plug className="h-[18px] w-[18px]" /> },
    { id: "mcp", label: "MCP Servers", icon: <Workflow className="h-[18px] w-[18px]" /> },
    { id: "providers", label: "AI Keys", icon: <KeyRound className="h-[18px] w-[18px]" /> },
    { id: "dashboard", label: "Usage", icon: <BarChart3 className="h-[18px] w-[18px]" /> },
  ];

  const isSiteView = view === "skills";

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#060D1A] text-slate-100">
      {/* 1. Far-left Slim Icon Rail (hidden on public site view) */}
      {!isSiteView && (
      <aside className="flex w-[52px] shrink-0 flex-col items-center justify-between border-r border-[#142542] bg-[#081121] py-3">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setView("chat")}
            title="SnowPilot"
            className="mb-2 flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-blue-500/35 bg-[#0F203D] cursor-pointer"
          >
            <img
              src="/assets/snowpilot-icon.png"
              alt="SnowPilot"
              className="h-full w-full object-cover"
            />
          </button>

          {railItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  active
                    ? "bg-blue-600/20 text-sky-400"
                    : "text-slate-400 hover:bg-[#11203B] hover:text-white"
                }`}
              >
                {item.icon}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setView("settings")}
            title="Settings"
            aria-label="Settings"
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              view === "settings"
                ? "bg-blue-600/20 text-sky-400"
                : "text-slate-400 hover:bg-[#11203B] hover:text-white"
            }`}
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
        </div>
      </aside>
      )}

      {/* 2. Collapsible Projects & Chats Sidebar (hidden on public site view) */}
      {!isSiteView && sidebarOpen && (
        <aside className="hidden w-[256px] shrink-0 flex-col border-r border-[#142542] bg-[#0A1426] md:flex">
          {/* Sidebar Brand Header */}
          <div className="flex h-[46px] items-center justify-between border-b border-[#142542] px-4">
            <span className="text-[15px] font-semibold tracking-tight text-white">
              Snow<span className="text-sky-400">Pilot</span>
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              title="Collapse sidebar"
              className="rounded-md p-1 text-slate-400 hover:bg-[#132544] hover:text-white cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* Primary Sidebar Actions */}
          <div className="space-y-0.5 px-2.5 pt-3">
            <button
              type="button"
              onClick={() => setView("skills")}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-300 transition-colors hover:bg-[#12223E] hover:text-white cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-sky-400" />
              <span>Skills Showcase</span>
            </button>
            <button
              type="button"
              onClick={() => createNewChat()}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-200 transition-colors hover:bg-[#12223E] hover:text-white cursor-pointer"
            >
              <SquarePen className="h-4 w-4 text-slate-400" />
              <span>New chat</span>
            </button>
            <button
              type="button"
              onClick={() => setView("assets")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                view === "assets"
                  ? "bg-[#122444] text-white"
                  : "text-slate-300 hover:bg-[#12223E] hover:text-white"
              }`}
            >
              <Box className="h-4 w-4 text-slate-400" />
              <span>3D Asset Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setView("docs")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                view === "docs"
                  ? "bg-[#122444] text-white"
                  : "text-slate-300 hover:bg-[#12223E] hover:text-white"
              }`}
            >
              <FileText className="h-4 w-4 text-slate-400" />
              <span>Google Docs</span>
            </button>
            <button
              type="button"
              onClick={() => setView("plugins")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                view === "plugins"
                  ? "bg-[#122444] text-white"
                  : "text-slate-300 hover:bg-[#12223E] hover:text-white"
              }`}
            >
              <Plug className="h-4 w-4 text-slate-400" />
              <span>Roblox &amp; Blender Plugins</span>
            </button>
            <button
              type="button"
              onClick={() => setView("mcp")}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                view === "mcp"
                  ? "bg-[#122444] text-white"
                  : "text-slate-300 hover:bg-[#12223E] hover:text-white"
              }`}
            >
              <Workflow className="h-4 w-4 text-slate-400" />
              <span>MCP Servers</span>
            </button>
          </div>

          {/* Projects Tree */}
          <div className="mt-4 flex-1 overflow-y-auto px-2.5">
            <div className="mb-1.5 flex items-center justify-between px-2">
              <span className="text-[11.5px] font-medium text-slate-500">Projects</span>
              <button
                type="button"
                onClick={() => setAddingProject((v) => !v)}
                title="New project folder"
                className="rounded p-0.5 text-slate-500 hover:bg-[#132544] hover:text-slate-200 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </div>

            {addingProject && (
              <div className="mb-2 flex items-center gap-1 px-1">
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") createProject();
                    if (e.key === "Escape") setAddingProject(false);
                  }}
                  placeholder="Project name..."
                  className="min-w-0 flex-1 rounded-md border border-blue-500/40 bg-[#081121] px-2 py-1 text-[12px] text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={createProject}
                  className="rounded-md bg-blue-600 px-2 py-1 text-[11px] font-medium text-white cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}

            <div className="space-y-1">
              {projects.map((proj) => {
                const projChats = chats.filter((c) => c.projectId === proj.id);
                return (
                  <div key={proj.id}>
                    <div className="group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] font-medium text-slate-300 hover:bg-[#101E38]">
                      <button
                        type="button"
                        onClick={() =>
                          setProjects((prev) =>
                            prev.map((p) =>
                              p.id === proj.id ? { ...p, expanded: !p.expanded } : p
                            )
                          )
                        }
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                      >
                        {proj.expanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        )}
                        <Folder className="h-3.5 w-3.5 shrink-0 text-blue-400/80" />
                        <span className="truncate">{proj.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => createNewChat(proj.id)}
                        title={`New chat in ${proj.name}`}
                        className="rounded p-0.5 text-slate-500 opacity-0 transition-opacity hover:text-white group-hover:opacity-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {proj.expanded && (
                      <div className="ml-4 mt-0.5 space-y-0.5 border-l border-[#16294A] pl-2">
                        {projChats.length === 0 ? (
                          <div className="px-2 py-1 text-[11.5px] text-slate-500">
                            No chats yet
                          </div>
                        ) : (
                          projChats.map((c) => {
                            const active = view === "chat" && activeChatId === c.id;
                            return (
                              <div
                                key={c.id}
                                className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[12.5px] transition-colors ${
                                  active
                                    ? "bg-[#14284B] text-white"
                                    : "text-slate-400 hover:bg-[#101F39] hover:text-slate-100"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => openChat(c.id)}
                                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
                                >
                                  <MessageSquare className="h-3 w-3 shrink-0 opacity-70" />
                                  <span className="truncate">{c.title}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteChat(c.id)}
                                  title="Delete chat"
                                  className="rounded p-0.5 text-slate-500 opacity-0 hover:text-red-300 group-hover:opacity-100 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Sidebar Cards: Free AI Credits + Studio & Blender Bridge */}
          <div className="space-y-2.5 border-t border-[#142542] p-3">
            <div className="rounded-xl border border-[#1D3560] bg-[#0D1A33] p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-slate-400">
                  {hasUnlimited ? "Unlimited Access" : "Free AI Credits"}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    hasUnlimited
                      ? "text-emerald-400"
                      : wallet.credits === 0
                        ? "text-red-400"
                        : "text-sky-400"
                  }`}
                >
                  {hasUnlimited ? "∞ Free" : `${wallet.credits} left`}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#081121]">
                <div
                  className={`h-full rounded-full transition-all ${
                    hasUnlimited
                      ? "bg-emerald-500"
                      : wallet.credits === 0
                        ? "bg-red-500"
                        : wallet.credits <= 10
                          ? "bg-amber-400"
                          : "bg-blue-500"
                  }`}
                  style={{
                    width: hasUnlimited
                      ? "100%"
                      : `${Math.min(100, Math.round((wallet.credits / 100) * 100))}%`,
                  }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-mono">{wallet.deviceTag || "Shared device"}</span>
                <span className="font-mono tabular-nums">{todayMessages} msgs today</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPromoTab(isOwnerEmail(signedInEmail) ? "crates" : "redeem");
                  setPromoOpen(true);
                }}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-blue-500 cursor-pointer"
              >
                <Gift className="h-3.5 w-3.5" />
                {isOwnerEmail(signedInEmail) ? "Discord Crates & Codes" : "Redeem Code"}
              </button>
            </div>

            <div className="rounded-xl border border-[#1A315A] bg-[#0B172E] p-3">
              <div className="text-[12px] font-semibold text-slate-200">
                Studio &amp; Blender Bridge
              </div>
              <p className="mt-1 text-[11.5px] leading-snug text-slate-400">
                Download the Luau plugin and Python add-on to build live in 3D.
              </p>
              <button
                type="button"
                onClick={() => setView("plugins")}
                className="mt-2.5 w-full rounded-lg border border-blue-500/35 bg-blue-500/10 py-1.5 text-[12px] font-medium text-sky-300 transition-colors hover:bg-blue-500/20 cursor-pointer"
              >
                Get Plugins
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* 3. Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {isSiteView ? (
          <header className="flex h-[58px] shrink-0 items-center justify-between gap-4 border-b border-[#142542] bg-[#070E1C]/95 px-6 backdrop-blur-md sm:px-10">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-blue-500/35 bg-[#0F203D]">
                <img
                  src="/assets/snowpilot-icon.png"
                  alt="SnowPilot"
                  className="h-full w-full object-cover"
                />
              </div>
              <span className="text-[16px] font-semibold tracking-tight text-white">
                Snow<span className="text-sky-400">Pilot</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isOwnerFree && (
                <button
                  type="button"
                  onClick={() => setPushUpdateOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 text-[13px] font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
                >
                  <Rocket className="h-4 w-4 text-sky-300" />
                  <span className="hidden sm:inline">Push Update</span>
                </button>
              )}
              {signedInEmail ? (
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#1E355E] bg-[#0B162B] px-2.5 text-[13px] font-medium text-slate-100 transition-colors hover:border-blue-500/45 whitespace-nowrap cursor-pointer"
                >
                  {signedInPhoto ? (
                    <img
                      src={signedInPhoto}
                      alt={signedInName || signedInEmail}
                      referrerPolicy="no-referrer"
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600/30 text-[11px] font-semibold text-sky-300">
                      {(signedInName || signedInEmail).slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden max-w-[110px] truncate sm:inline">
                    {signedInName || signedInEmail.split("@")[0]}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setAuthOpen(true);
                    }}
                    className="inline-flex h-9 items-center rounded-lg px-3 text-[13px] font-medium text-slate-200 transition-colors hover:bg-[#11203B] hover:text-white whitespace-nowrap cursor-pointer"
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("signup");
                      setAuthOpen(true);
                    }}
                    className="inline-flex h-9 items-center rounded-lg border border-[#234070] bg-[#0B162B] px-3.5 text-[13px] font-semibold text-white transition-colors hover:border-blue-500/50 hover:bg-[#11203B] whitespace-nowrap cursor-pointer"
                  >
                    Sign Up
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setView("settings");
                  setTimeout(() => {
                    document.getElementById("desktop-app")?.scrollIntoView({ behavior: "smooth" });
                  }, 60);
                }}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Download</span>
              </button>
            </div>
          </header>
        ) : (
        <header className="flex h-[46px] shrink-0 items-center justify-between gap-4 border-b border-[#142542] bg-[#081121] px-3">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                title="Expand sidebar"
                className="mr-1 hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-[#132544] hover:text-white md:flex cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            {view === "chat" ? (
              <>
                {openTabs.map((tab) => {
                  const isActive = tab.id === activeChatId;
                  return (
                    <div
                      key={tab.id}
                      className={`group flex h-8 max-w-[190px] shrink-0 items-center gap-2 rounded-lg border px-2.5 text-[12.5px] transition-colors ${
                        isActive
                          ? "border-[#213B6B] bg-[#0E1C36] text-white"
                          : "border-transparent text-slate-400 hover:bg-[#0D1A31] hover:text-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openChat(tab.id)}
                        className="min-w-0 flex-1 truncate text-left whitespace-nowrap cursor-pointer"
                      >
                        {tab.title}
                      </button>
                      {openTabs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => closeTab(tab.id)}
                          aria-label={`Close ${tab.title}`}
                          className="rounded p-0.5 text-slate-500 hover:bg-[#1B3159] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => createNewChat()}
                  title="New chat tab"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-[#12223E] hover:text-white cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div className="px-2 text-[13.5px] font-semibold text-white whitespace-nowrap">
                {view === "docs"
                  ? "Google Docs"
                  : view === "plugins"
                    ? "Roblox & Blender Plugins"
                    : view === "mcp"
                      ? "MCP Servers"
                      : view === "providers"
                      ? "AI Accounts & API Keys"
                      : view === "assets"
                        ? "3D Asset Studio"
                        : view === "dashboard"
                          ? "Usage Dashboard"
                          : "Settings"}
              </div>
            )}
          </div>

          {/* Right Live Bridge Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {view === "chat" && activeChat && activeChat.messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const transcript = activeChat.messages
                    .map((m) => `${m.role === "user" ? "User" : "SnowPilot"}:\n${m.content}`)
                    .join("\n\n---\n\n");
                  setDocDraftSeed({
                    title: activeChat.title === "New Chat" ? "SnowPilot Notes" : activeChat.title,
                    content: transcript,
                  });
                  setView("docs");
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1B3159] bg-[#0B162B] px-2.5 text-[12px] font-medium text-slate-300 transition-colors hover:border-blue-500/45 hover:text-white whitespace-nowrap cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Save to Docs</span>
              </button>
            )}
            {isOwnerFree && (
              <button
                type="button"
                onClick={() => setPushUpdateOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 text-[12px] font-medium text-sky-200 transition-colors hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
              >
                <Rocket className="h-3.5 w-3.5 text-sky-300" />
                <span className="hidden sm:inline">Push Update</span>
              </button>
            )}
            {signedInEmail ? (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                title={signedInEmail}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1B3159] bg-[#0B162B] px-2 text-[12px] font-medium text-slate-200 transition-colors hover:border-blue-500/45 hover:text-white whitespace-nowrap cursor-pointer"
              >
                {signedInPhoto ? (
                  <img
                    src={signedInPhoto}
                    alt={signedInName || signedInEmail}
                    referrerPolicy="no-referrer"
                    className="h-4 w-4 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-blue-600/30 text-[10px] font-semibold text-sky-300">
                    {(signedInName || signedInEmail).slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[90px] truncate sm:inline">
                  {signedInName || signedInEmail.split("@")[0]}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthOpen(true);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1B3159] bg-[#0B162B] px-2.5 text-[12px] font-medium text-slate-200 transition-colors hover:border-blue-500/45 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Log In
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setView("settings");
                setTimeout(() => {
                  document.getElementById("desktop-app")?.scrollIntoView({ behavior: "smooth" });
                }, 60);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 text-[12px] font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              onClick={() => setView("plugins")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1B3159] bg-[#0B162B] px-2.5 text-[12px] font-medium text-slate-300 transition-colors hover:border-blue-500/45 hover:text-white whitespace-nowrap cursor-pointer"
            >
              <Gamepad2 className="h-3.5 w-3.5 text-blue-400" />
              <span className="hidden sm:inline">
                {bridgeStatus.roblox.connected ? "Studio connected" : "Studio plugin"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setView("plugins")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1B3159] bg-[#0B162B] px-2.5 text-[12px] font-medium text-slate-300 transition-colors hover:border-sky-500/45 hover:text-white whitespace-nowrap cursor-pointer"
            >
              <Box className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">
                {bridgeStatus.blender.connected ? "Blender connected" : "Blender add-on"}
              </span>
            </button>
          </div>
        </header>
        )}

        {/* Live Owner-Pushed Update Banner */}
        {latestUpdate && latestUpdate.id !== dismissedUpdateId && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-blue-500/35 bg-[#0C1E3D] px-4 py-2 text-[12.5px] text-slate-100 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <Rocket className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="font-mono font-semibold text-sky-300">{latestUpdate.version}</span>
              <span className="font-semibold text-white">{latestUpdate.title}</span>
              {latestUpdate.notes && (
                <span className="truncate text-slate-300">— {latestUpdate.notes}</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {latestUpdate.forceRefresh && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Refresh
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setDismissedUpdateId(latestUpdate.id);
                  try {
                    localStorage.setItem("snowpilot.dismissedUpdate.v1", latestUpdate.id);
                  } catch {
                    // ignore
                  }
                }}
                aria-label="Dismiss update banner"
                className="rounded p-1 text-slate-400 hover:bg-[#162F5A] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Surface */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {view === "skills" && (
            <ShowcaseView
              onOpenChat={() => setView("chat")}
              onRunSkill={(prompt, target) => {
                const thread = createNewChat(
                  target === "blender"
                    ? projects.find((p) => p.name.toLowerCase().includes("blender"))?.id ||
                        projects[0]?.id
                    : projects[0]?.id,
                  target
                );
                sendMessage(prompt, undefined, target, thread);
              }}
              onOpenPlugins={() => setView("plugins")}
              onOpenMcp={() => setView("mcp")}
              onOpenPromo={() => setPromoOpen(true)}
              onOpenSettings={() => setView("settings")}
              onNotify={notify}
            />
          )}

          {view === "chat" && (
            <ChatWorkspace
              chat={activeChat}
              sending={sending}
              serverGeminiConfigured={serverGeminiConfigured}
              providerConfigs={providerConfigs}
              selectedProvider={selection.provider}
              selectedModel={selection.model}
              reasoning={reasoning}
              onSelectModel={(provider, model) => setSelection({ provider, model })}
              onChangeReasoning={setReasoning}
              onChangeTarget={(target) => {
                if (!activeChat) return;
                setChats((prev) =>
                  prev.map((c) => (c.id === activeChat.id ? { ...c, target } : c))
                );
              }}
              onSendMessage={(text, media, overrideTarget) =>
                sendMessage(text, media, overrideTarget)
              }
              onSendToRoblox={(code, label) =>
                sendToRobloxBridge("run_luau", { source: code, label }, label)
              }
              onSendToBlender={(code, label) =>
                sendToBlenderBridge("run_python", { source: code, label }, label)
              }
              onOpenProviders={() => setView("providers")}
              credits={wallet.credits}
              creditCost={REASONING_CREDIT_COST[reasoning] || 1}
              isOwnerFree={hasUnlimited}
              onOpenPromo={() => setPromoOpen(true)}
              onOpenDownloads={() => {
                setView("settings");
                setTimeout(() => {
                  document.getElementById("desktop-app")?.scrollIntoView({ behavior: "smooth" });
                }, 60);
              }}
              onRetryLast={retryLast}
            />
          )}

          {view === "docs" && (
            <GoogleDocsView
              draftSeed={docDraftSeed}
              onClearDraftSeed={() => setDocDraftSeed(null)}
              onSendDocToChat={(title, content) => {
                const thread = createNewChat(projects[0]?.id, settings.defaultTarget);
                const snippet = content.trim().slice(0, 12000);
                sendMessage(
                  `Here is my Google Doc "${title}":\n\n${snippet || "(Empty document)"}\n\nPlease review it and help me turn it into Roblox Luau or Blender Python scripts.`,
                  undefined,
                  settings.defaultTarget,
                  thread
                );
              }}
              onNotify={notify}
            />
          )}

          {view === "providers" && (
            <ProvidersView
              serverGeminiConfigured={serverGeminiConfigured}
              providerConfigs={providerConfigs}
              selectedProvider={selection.provider}
              onUpdateConfig={handleUpdateProviderConfig}
              onSelectActive={(provider, model) => setSelection({ provider, model })}
              onNotify={notify}
            />
          )}

          {view === "plugins" && (
            <PluginsView
              bridgeStatus={bridgeStatus}
              onRefreshStatus={refreshBridgeStatus}
              onSendToRoblox={sendToRobloxBridge}
              onSendToBlender={sendToBlenderBridge}
              onNotify={notify}
            />
          )}

          {view === "mcp" && (
            <MCPView
              configs={mcpConfigs}
              bridgeStatus={bridgeStatus}
              onUpdateConfig={(id, next) =>
                setMcpConfigs((prev) => ({
                  ...prev,
                  [id]: { ...prev[id], ...next },
                }))
              }
              onSendToRoblox={sendToRobloxBridge}
              onSendToBlender={sendToBlenderBridge}
              onOpenPlugins={() => setView("plugins")}
              onPromptInChat={(prompt, target) => {
                const thread = createNewChat(
                  target === "blender"
                    ? projects.find((p) => p.name.toLowerCase().includes("blender"))?.id ||
                        projects[0]?.id
                    : projects[0]?.id,
                  target
                );
                sendMessage(prompt, undefined, target, thread);
              }}
              onNotify={notify}
            />
          )}

          {view === "assets" && (
            <AssetStudioView
              onGenerateInChat={(prompt, target) => {
                const thread = createNewChat(
                  target === "blender"
                    ? projects.find((p) => p.name.toLowerCase().includes("blender"))?.id ||
                        projects[0]?.id
                    : projects[0]?.id,
                  target
                );
                sendMessage(prompt, undefined, target, thread);
              }}
              onSpawnPresetRoblox={() =>
                sendToRobloxBridge(
                  "run_luau",
                  { source: ROBLOX_PRESET_SCRIPT, label: "Spawn Pine Tree" },
                  "Spawn Stylized Pine Tree"
                )
              }
              onSpawnPresetBlender={() =>
                sendToBlenderBridge(
                  "run_python",
                  { source: BLENDER_PRESET_SCRIPT, label: "Spawn Pine Tree" },
                  "Spawn Stylized Pine Tree"
                )
              }
            />
          )}

          {view === "dashboard" && (
            <DashboardView
              usage={usage}
              chats={chats}
              connectedCount={connectedCount}
              selectedProvider={selection.provider}
              wallet={wallet}
              isOwnerFree={hasUnlimited}
              isSignedInOwner={isOwnerFree}
              onOpenPromo={() => setPromoOpen(true)}
              onOpenPushUpdate={() => setPushUpdateOpen(true)}
            />
          )}

          {view === "settings" && (
            <SettingsView
              settings={settings}
              serverGeminiConfigured={serverGeminiConfigured}
              providerConfigs={providerConfigs}
              selectedProvider={selection.provider}
              onUpdateConfig={handleUpdateProviderConfig}
              onSelectActive={(provider, model) => setSelection({ provider, model })}
              onNotify={notify}
              onUpdateSettings={setSettings}
              onExportWorkspace={handleExportWorkspace}
              onResetWorkspace={handleResetWorkspace}
            />
          )}
        </main>
      </div>

      {/* Offline connectivity notice */}
      <OfflineIndicator />

      {/* Free AI Credits & Discord Crates Modal */}
      <PromoCodesModal
        open={promoOpen}
        initialTab={promoTab}
        wallet={wallet}
        isOwnerFree={hasUnlimited}
        signedInEmail={signedInEmail}
        onOwnerSignIn={async () => {
          try {
            const user = await ownerGoogleSignIn();
            setSignedInEmail(user.email || null);
            if (isOwnerEmail(user.email)) {
              notify("Owner access verified — unlimited free AI & Discord crates unlocked!", "success");
            } else {
              notify(`Signed in as ${user.email || "user"}. Standard credit plan active.`, "info");
            }
          } catch (err: any) {
            if (err?.code !== "auth/popup-closed-by-user") {
              notify(String(err?.message || "Google sign-in failed."), "error");
            }
          }
        }}
        onOwnerSignOut={async () => {
          try {
            await googleSignOut();
            setSignedInEmail(null);
            notify("Signed out.", "info");
          } catch {
            notify("Could not sign out.", "error");
          }
        }}
        onClose={() => setPromoOpen(false)}
        onRedeem={handleRedeemPromo}
        onSyncWallet={applyServerWallet}
        onPreviewCrate={(id) => setActiveCrateId(id)}
        onNotify={notify}
      />

      {/* Discord Credit Crate Claim Modal */}
      <CrateClaimModal
        crateId={activeCrateId}
        alreadyRedeemedCodes={wallet.redeemedCodes}
        onClose={() => {
          setActiveCrateId(null);
          if (typeof window !== "undefined" && window.location.search.includes("crate=")) {
            const url = new URL(window.location.href);
            url.searchParams.delete("crate");
            window.history.replaceState({}, "", url.pathname + url.search + url.hash);
          }
        }}
        onRedeem={(code, credits) => handleRedeemPromo(code, credits, false)}
        onSyncWallet={applyServerWallet}
        onNotify={notify}
      />

      {/* Owner Live Push Update Modal */}
      <PushUpdateModal
        open={pushUpdateOpen}
        isSignedInOwner={isOwnerFree}
        onOwnerSignIn={async () => {
          try {
            const user = await ownerGoogleSignIn();
            setSignedInEmail(user.email || null);
            if (isOwnerEmail(user.email)) {
              notify("Owner access verified!", "success");
            } else {
              notify(`Signed in as ${user.email || "user"}. Only the owner can push updates.`, "info");
            }
          } catch (err: any) {
            if (err?.code !== "auth/popup-closed-by-user") {
              notify(String(err?.message || "Google sign-in failed."), "error");
            }
          }
        }}
        onClose={() => setPushUpdateOpen(false)}
        onPushed={(u) => {
          setLatestUpdate(u);
          setDismissedUpdateId(null);
          try {
            localStorage.removeItem("snowpilot.dismissedUpdate.v1");
          } catch {
            // ignore
          }
        }}
        onDeleted={(id) => {
          if (latestUpdate?.id === id) {
            fetchLatestUpdate();
          }
        }}
        onNotify={notify}
      />

      {/* Sign In / Sign Up Account Modal */}
      <AuthModal
        open={authOpen}
        initialMode={authMode}
        signedInEmail={signedInEmail}
        signedInName={signedInName}
        signedInPhoto={signedInPhoto}
        wallet={wallet}
        hasUnlimited={hasUnlimited}
        onClose={() => setAuthOpen(false)}
        onAuthChanged={(email, name, photo) => {
          setSignedInEmail(email);
          setSignedInName(name);
          setSignedInPhoto(photo);
          syncWalletFromServer();
        }}
        onOpenPromo={() => {
          setPromoTab(isOwnerEmail(signedInEmail) ? "crates" : "redeem");
          setPromoOpen(true);
        }}
        onOpenPushUpdate={() => setPushUpdateOpen(true)}
        onNotify={notify}
      />

      {/* Subtle Toast Banner */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-2.5 text-[13px] font-medium shadow-2xl sp-fade-up ${
            toast.type === "success"
              ? "border-emerald-500/40 bg-[#0A2018] text-emerald-200"
              : toast.type === "error"
                ? "border-red-500/40 bg-[#250E15] text-red-200"
                : "border-blue-500/40 bg-[#0E1E3A] text-sky-100"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
