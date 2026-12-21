import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Box,
  ChevronDown,
  Download,
  Gamepad2,
  Gift,
  KeyRound,
  Layers,
  Loader2,
  Paperclip,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type {
  ChatThread,
  ImageAttachment,
  ProviderId,
  ProviderKeyConfig,
  ReasoningLevel,
  TargetTool,
} from "../types.ts";
import { PROVIDER_MAP, PROVIDERS, STARTER_PROMPTS } from "../data/providers.ts";
import { MessageContent } from "./MessageContent.tsx";

interface ChatWorkspaceProps {
  chat: ChatThread | null;
  sending: boolean;
  serverGeminiConfigured: boolean;
  providerConfigs: Partial<Record<ProviderId, ProviderKeyConfig>>;
  selectedProvider: ProviderId;
  selectedModel: string;
  reasoning: ReasoningLevel;
  onSelectModel: (provider: ProviderId, model: string) => void;
  onChangeReasoning: (level: ReasoningLevel) => void;
  onChangeTarget: (target: TargetTool) => void;
  onSendMessage: (text: string, image?: ImageAttachment, overrideTarget?: TargetTool) => void;
  onSendToRoblox: (code: string, label: string) => void;
  onSendToBlender: (code: string, label: string) => void;
  onOpenProviders: () => void;
  onOpenDownloads: () => void;
  onRetryLast: () => void;
  credits: number;
  creditCost: number;
  isOwnerFree?: boolean;
  onOpenPromo: () => void;
}

const TARGET_OPTIONS: Array<{ id: TargetTool; label: string; icon: React.ReactNode }> = [
  { id: "auto", label: "Auto", icon: <Layers className="h-3.5 w-3.5" /> },
  { id: "roblox", label: "Roblox Studio", icon: <Gamepad2 className="h-3.5 w-3.5" /> },
  { id: "blender", label: "Blender 3D", icon: <Box className="h-3.5 w-3.5" /> },
  { id: "both", label: "Both", icon: <Layers className="h-3.5 w-3.5" /> },
];

const REASONING_OPTIONS: Array<{ id: ReasoningLevel; label: string }> = [
  { id: "fast", label: "Fast" },
  { id: "balanced", label: "Balanced" },
  { id: "deep", label: "Deep" },
];

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  chat,
  sending,
  serverGeminiConfigured,
  providerConfigs,
  selectedProvider,
  selectedModel,
  reasoning,
  onSelectModel,
  onChangeReasoning,
  onChangeTarget,
  onSendMessage,
  onSendToRoblox,
  onSendToBlender,
  onOpenProviders,
  onOpenDownloads,
  onRetryLast,
  credits,
  creditCost,
  isOwnerFree = false,
  onOpenPromo,
}) => {
  const [input, setInput] = useState("");
  const [image, setImage] = useState<ImageAttachment | null>(null);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelQuery, setModelQuery] = useState("");
  const [targetMenuOpen, setTargetMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const targetMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const messages = chat?.messages || [];
  const activeTarget: TargetTool = chat?.target || "auto";
  const activeProviderMeta = PROVIDER_MAP[selectedProvider] || PROVIDERS[0];
  const activeModelMeta =
    activeProviderMeta.models.find((m) => m.id === selectedModel) || {
      id: selectedModel || activeProviderMeta.defaultModel,
      label: selectedModel || activeProviderMeta.defaultModel,
      provider: activeProviderMeta.id,
      description: "Custom model ID",
    };

  const normalizedQuery = modelQuery.trim().toLowerCase();
  const filteredProviders = PROVIDERS.map((prov) => ({
    prov,
    models: normalizedQuery
      ? prov.models.filter(
          (m) =>
            m.label.toLowerCase().includes(normalizedQuery) ||
            m.id.toLowerCase().includes(normalizedQuery) ||
            prov.name.toLowerCase().includes(normalizedQuery) ||
            prov.shortName.toLowerCase().includes(normalizedQuery)
        )
      : prov.models,
  })).filter((entry) => entry.models.length > 0);

  const isProviderReady = (pid: ProviderId) => {
    const hasPersonal = Boolean(providerConfigs[pid]?.apiKey?.trim());
    if (pid === "google") return hasPersonal || serverGeminiConfigured;
    return hasPersonal;
  };

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
      if (targetMenuRef.current && !targetMenuRef.current.contains(e.target as Node)) {
        setTargetMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleTextareaChange = (val: string) => {
    setInput(val);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
      if (base64) {
        setImage({
          name: file.name,
          mime: file.type,
          data: base64,
          previewUrl: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const outOfCredits = !isOwnerFree && credits < creditCost;

  const submit = (text?: string, overrideTarget?: TargetTool) => {
    const content = (text ?? input).trim();
    if (!content && !image) return;
    if (sending) return;
    if (outOfCredits) {
      onOpenPromo();
      return;
    }
    onSendMessage(content || "Describe this screenshot and help me fix it.", image || undefined, overrideTarget);
    setInput("");
    setImage(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const activeTargetInfo = TARGET_OPTIONS.find((t) => t.id === activeTarget) || TARGET_OPTIONS[0];
  const activeReady = isProviderReady(selectedProvider);

  return (
    <div className="relative flex h-full flex-1 flex-col overflow-hidden bg-[#060D1A]">
      {/* Subtle deep-blue radial studio light matching Ropilot depth in SnowPilot blue */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[460px] opacity-60"
        style={{
          background:
            "radial-gradient(circle at 50% 24%, rgba(37, 99, 235, 0.14), rgba(6, 13, 26, 0) 62%)",
        }}
      />

      {/* Scrollable Center Viewport */}
      <div className="relative flex-1 overflow-y-auto px-4 sm:px-8">
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center py-10 text-center sp-fade-up">
            {/* Iconic Centered Glowing SnowPilot Logo Tile (Blue analog of Ropilot hero tile) */}
            <div className="sp-hero-glow mb-6 flex h-[74px] w-[74px] items-center justify-center overflow-hidden rounded-[20px] bg-gradient-to-br from-[#17366E] to-[#0C1D3E] p-1.5">
              <img
                src="/assets/snowpilot-icon.png"
                alt="SnowPilot"
                className="h-full w-full rounded-[14px] object-cover"
              />
            </div>

            <h1 className="text-[28px] font-semibold tracking-tight text-white sm:text-[32px]">
              Ready to start building?
            </h1>
            <p className="mt-2.5 max-w-md text-[14.5px] leading-relaxed text-slate-400">
              Create Roblox Luau scripts, build Blender 3D models, and switch seamlessly between Gemini, GPT, and Claude.
            </p>

            {/* Starter Quick Prompts */}
            <div className="mt-8 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => submit(item.prompt, item.target)}
                  className="group rounded-xl border border-[#192C4E] bg-[#0B162B]/90 px-4 py-3.5 text-left transition-all duration-150 hover:border-blue-500/45 hover:bg-[#10203D] cursor-pointer"
                >
                  <div className="text-[13.5px] font-medium text-slate-100 transition-colors group-hover:text-sky-300">
                    {item.title}
                  </div>
                  <div className="mt-1 text-[12px] leading-snug text-slate-400">
                    {item.subtitle}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenDownloads}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-blue-500 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download desktop app &amp; where to install
              </button>
              {!activeReady && (
                <button
                  type="button"
                  onClick={onOpenProviders}
                  className="inline-flex items-center gap-2 rounded-lg border border-blue-500/35 bg-blue-500/10 px-4 py-2 text-[12.5px] font-medium text-sky-300 transition-colors hover:bg-blue-500/20 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Connect an API key for {activeProviderMeta.name}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-8">
            {messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isLast = idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={`flex sp-fade-up ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {isUser ? (
                    <div className="max-w-[82%] rounded-2xl bg-[#163161] px-4 py-3 text-[14.5px] leading-relaxed text-slate-50 shadow-sm">
                      {msg.image && (
                        <img
                          src={msg.image.previewUrl}
                          alt={msg.image.name}
                          className="mb-2.5 max-h-56 rounded-lg border border-blue-400/20 object-contain"
                        />
                      )}
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>
                  ) : (
                    <div className="flex w-full gap-3.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#213B6B] bg-[#0D1A33]">
                        <img
                          src="/assets/snowpilot-icon.png"
                          alt="SnowPilot"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2 text-[12px] text-slate-400">
                          <span className="font-medium text-slate-200">SnowPilot</span>
                          <span aria-hidden="true">·</span>
                          <span>{msg.model || selectedModel}</span>
                        </div>
                        {msg.error ? (
                          <div className="rounded-xl border border-red-500/30 bg-red-950/25 px-4 py-3 text-[13.5px] text-red-200">
                            <p>{msg.content}</p>
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              {isLast && (
                                <button
                                  type="button"
                                  onClick={onRetryLast}
                                  className="inline-flex items-center gap-1.5 rounded-md bg-red-500/20 px-3 py-1 text-[12px] font-medium text-red-100 hover:bg-red-500/30 cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Try again
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={onOpenProviders}
                                className="inline-flex items-center gap-1.5 rounded-md bg-[#13264A] px-3 py-1 text-[12px] font-medium text-sky-200 hover:bg-[#1A3463] cursor-pointer"
                              >
                                <KeyRound className="h-3 w-3" />
                                Check API Keys
                              </button>
                            </div>
                          </div>
                        ) : (
                          <MessageContent
                            content={msg.content}
                            onSendToRoblox={onSendToRoblox}
                            onSendToBlender={onSendToBlender}
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {sending && (
              <div className="flex gap-3.5 sp-fade-up">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-blue-500/40 bg-[#0D1A33]">
                  <img
                    src="/assets/snowpilot-icon.png"
                    alt="SnowPilot"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex items-center gap-2.5 pt-1 text-[13.5px] text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                  <span>Thinking with {activeModelMeta.label}...</span>
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Floating Glassmorphic Composer (matching Ropilot layout in SnowPilot blue) */}
      <div className="relative px-4 pb-5 pt-2 sm:px-8">
        <div className="mx-auto max-w-3xl">
          {outOfCredits && (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/35 px-4 py-2.5 text-[12.5px] text-amber-100">
              <span>
                Out of free AI credits ({credits} left, need {creditCost}). AI replies are paused until you redeem a hidden code or claim a Discord crate drop.
              </span>
              <button
                type="button"
                onClick={onOpenPromo}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-[12px] font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <Gift className="h-3.5 w-3.5" />
                Redeem Code
              </button>
            </div>
          )}
          <div className="sp-composer-shadow rounded-[20px] bg-[#0B162B]/95 px-4 pb-2.5 pt-3.5 backdrop-blur-md transition-shadow">
            {image && (
              <div className="mb-2.5 flex items-center gap-2.5 rounded-lg border border-[#1E355E] bg-[#0F1F3A] px-2.5 py-2">
                <img
                  src={image.previewUrl}
                  alt={image.name}
                  className="h-10 w-10 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium text-slate-200">
                    {image.name}
                  </div>
                  <div className="text-[11px] text-slate-400">Image attached for AI analysis</div>
                </div>
                <button
                  type="button"
                  onClick={() => setImage(null)}
                  className="rounded p-1 text-slate-400 hover:bg-[#192E54] hover:text-white cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => handleTextareaChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask SnowPilot anything, or reference objects in Roblox Studio or Blender..."
              className="max-h-[180px] min-h-[28px] w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {/* Left Controls: Attach + Target Mode */}
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  title="Attach screenshot or image"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#142544] hover:text-slate-100 cursor-pointer"
                >
                  <Paperclip className="h-4 w-4" />
                </button>

                {/* Target Mode Dropdown (Ropilot Auto Playtest analog) */}
                <div className="relative" ref={targetMenuRef}>
                  <button
                    type="button"
                    onClick={() => setTargetMenuOpen((o) => !o)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-slate-300 transition-colors hover:bg-[#142544] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {activeTargetInfo.icon}
                    <span>{activeTargetInfo.label}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>

                  {targetMenuOpen && (
                    <div className="absolute bottom-10 left-0 z-40 w-44 overflow-hidden rounded-xl border border-[#223B68] bg-[#0D1A33] p-1.5 shadow-2xl">
                      {TARGET_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onChangeTarget(opt.id);
                            setTargetMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] transition-colors cursor-pointer ${
                            activeTarget === opt.id
                              ? "bg-blue-600/20 text-sky-300"
                              : "text-slate-300 hover:bg-[#15284A] hover:text-white"
                          }`}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Controls: Model Picker + Reasoning + Send */}
              <div className="flex items-center gap-1.5">
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setModelMenuOpen((o) => !o)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-slate-200 transition-colors hover:bg-[#142544] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: activeReady ? activeProviderMeta.accent : "#475569",
                      }}
                    />
                    <span className="max-w-[150px] truncate">{activeModelMeta.label}</span>
                    <span className="hidden text-slate-500 sm:inline">
                      {REASONING_OPTIONS.find((r) => r.id === reasoning)?.label}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>

                  {modelMenuOpen && (
                    <div className="absolute bottom-10 right-0 z-40 w-[340px] max-w-[92vw] overflow-hidden rounded-xl border border-[#223B68] bg-[#0C182E] shadow-2xl">
                      <div className="flex items-center justify-between border-b border-[#192D52] px-3 py-2">
                        <span className="text-[12px] font-semibold text-slate-200">
                          Model &amp; Reasoning
                        </span>
                        <div className="flex items-center gap-0.5 rounded-md bg-[#081121] p-0.5">
                          {REASONING_OPTIONS.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => onChangeReasoning(r.id)}
                              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                                reasoning === r.id
                                  ? "bg-blue-600 text-white"
                                  : "text-slate-400 hover:text-white"
                              }`}
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="border-b border-[#192D52] px-2.5 py-2">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                          <input
                            type="text"
                            value={modelQuery}
                            onChange={(e) => setModelQuery(e.target.value)}
                            placeholder="Search Opus 5.5, Sonnet 5.5, GPT-6, Grok..."
                            className="w-full rounded-lg border border-[#1E355E] bg-[#081121] py-1.5 pl-8 pr-2.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="max-h-[320px] overflow-y-auto p-1.5">
                        {filteredProviders.length === 0 ? (
                          <div className="px-3 py-6 text-center text-[12px] text-slate-400">
                            No preset matches &ldquo;{modelQuery}&rdquo;. You can enter any custom model ID inside AI Keys or Settings.
                          </div>
                        ) : (
                          filteredProviders.map(({ prov, models }) => {
                            const ready = isProviderReady(prov.id);
                            return (
                              <div key={prov.id} className="mb-2 last:mb-0">
                                <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-medium text-slate-400">
                                  <span>{prov.name}</span>
                                  <span className={ready ? "text-emerald-400" : "text-slate-500"}>
                                    {ready ? "Ready" : "Key needed"}
                                  </span>
                                </div>
                                {models.map((m) => {
                                  const selected =
                                    selectedProvider === prov.id && selectedModel === m.id;
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        onSelectModel(prov.id, m.id);
                                        setModelMenuOpen(false);
                                        setModelQuery("");
                                      }}
                                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                        selected
                                          ? "bg-blue-600/20 text-white"
                                          : "text-slate-300 hover:bg-[#142748] hover:text-white"
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate text-[12.5px] font-medium">
                                          {m.label}
                                        </div>
                                        <div className="truncate text-[11px] text-slate-400">
                                          {m.description}
                                        </div>
                                      </div>
                                      {selected && (
                                        <span className="ml-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="border-t border-[#192D52] p-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setModelMenuOpen(false);
                            onOpenProviders();
                          }}
                          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#132544] py-2 text-[12px] font-medium text-sky-300 transition-colors hover:bg-[#1A3360] cursor-pointer"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Connect or manage API keys
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onOpenPromo}
                  title={
                    isOwnerFree
                      ? "Owner account — unlimited free AI"
                      : "Free AI credits — click to redeem a promo code"
                  }
                  className={`hidden items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-mono tabular-nums transition-colors sm:inline-flex cursor-pointer ${
                    isOwnerFree
                      ? "text-emerald-400 hover:bg-emerald-500/15"
                      : outOfCredits
                        ? "text-amber-300 hover:bg-amber-500/15"
                        : "text-slate-400 hover:bg-[#142544] hover:text-sky-300"
                  }`}
                >
                  <Gift className="h-3 w-3" />
                  <span>
                    {isOwnerFree
                      ? "∞ Unlimited"
                      : `${creditCost} credit${creditCost === 1 ? "" : "s"} · ${credits} left`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => submit()}
                  disabled={sending || outOfCredits || (!input.trim() && !image)}
                  aria-label="Send message"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white transition-all hover:bg-blue-500 disabled:bg-[#172B4D] disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
          <p className="mt-2 text-center text-[11px] text-slate-500">
            AI can make mistakes. Test scripts inside Roblox Studio or Blender before publishing.
          </p>
        </div>
      </div>
    </div>
  );
};
