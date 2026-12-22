import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Box,
  ChevronDown,
  Download,
  Film,
  Gamepad2,
  Gift,
  KeyRound,
  Layers,
  Loader2,
  Paperclip,
  Play,
  RotateCcw,
  Search,
  Upload,
  X,
} from "lucide-react";
import type {
  ChatThread,
  MediaAttachment,
  ProviderId,
  ProviderKeyConfig,
  ReasoningLevel,
  SavedMediaAttachment,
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
  onSendMessage: (
    text: string,
    attachments?: MediaAttachment[],
    overrideTarget?: TargetTool
  ) => void;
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

const MAX_ATTACHMENTS = 6;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);
const SUPPORTED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/mpeg",
  "video/ogg",
]);

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file: File): Promise<{ base64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const idx = dataUrl.indexOf(",");
      const base64 = idx >= 0 ? dataUrl.slice(idx + 1) : "";
      if (!base64) reject(new Error("Could not read file contents."));
      else resolve({ base64, dataUrl });
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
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
  const [attachments, setAttachments] = useState<MediaAttachment[]>([]);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [lightboxMedia, setLightboxMedia] = useState<SavedMediaAttachment | null>(null);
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

  const addMediaFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setMediaNotice(null);
    setProcessingMedia(true);

    try {
      const next: MediaAttachment[] = [];
      let totalBytes = attachments.reduce((sum, a) => sum + a.size, 0);
      let remainingSlots = MAX_ATTACHMENTS - attachments.length;
      const skipped: string[] = [];

      for (const file of incoming) {
        if (remainingSlots <= 0) {
          skipped.push(`Max ${MAX_ATTACHMENTS} files per message`);
          break;
        }
        const mime = (file.type || "").toLowerCase();
        const isImg = SUPPORTED_IMAGE_TYPES.has(mime);
        const isVid = SUPPORTED_VIDEO_TYPES.has(mime);
        if (!isImg && !isVid) {
          skipped.push(`${file.name} (unsupported format)`);
          continue;
        }
        const limit = isVid ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (file.size > limit) {
          skipped.push(`${file.name} (over ${isVid ? "15" : "10"} MB)`);
          continue;
        }
        if (totalBytes + file.size > MAX_TOTAL_BYTES) {
          skipped.push(`${file.name} (total over 20 MB)`);
          continue;
        }

        const { base64, dataUrl } = await readFileAsBase64(file);
        const previewUrl = isVid ? URL.createObjectURL(file) : dataUrl;
        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: isVid ? "video" : "image",
          name: file.name,
          mime: mime === "image/jpg" ? "image/jpeg" : mime,
          size: file.size,
          data: base64,
          previewUrl,
        });
        totalBytes += file.size;
        remainingSlots -= 1;
      }

      if (next.length > 0) {
        setAttachments((prev) => [...prev, ...next]);
      }
      if (skipped.length > 0) {
        setMediaNotice(`Skipped: ${skipped.join(" · ")}.`);
      }
    } catch {
      setMediaNotice("Could not load one or more files. Please try again.");
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void addMediaFiles(e.target.files);
    }
    e.target.value = "";
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target && target.previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((a) => a.id !== id);
    });
    setMediaNotice(null);
  };

  const handleClearAttachments = () => {
    setAttachments((prev) => {
      prev.forEach((a) => {
        if (a.previewUrl.startsWith("blob:")) URL.revokeObjectURL(a.previewUrl);
      });
      return [];
    });
    setMediaNotice(null);
  };

  const handleComposerPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files: File[] = [];
    for (const item of Array.from(e.clipboardData.items || [])) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file && (file.type.startsWith("image/") || file.type.startsWith("video/"))) {
          files.push(file);
        }
      }
    }
    if (files.length > 0) {
      void addMediaFiles(files);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void addMediaFiles(e.dataTransfer.files);
    }
  };

  const outOfCredits = !isOwnerFree && credits < creditCost;
  const hasVideoAttached = attachments.some((a) => a.kind === "video");

  const submit = (text?: string, overrideTarget?: TargetTool) => {
    const content = (text ?? input).trim();
    if (!content && attachments.length === 0) return;
    if (sending || processingMedia) return;
    if (outOfCredits) {
      onOpenPromo();
      return;
    }
    const defaultPrompt =
      attachments.some((a) => a.kind === "video")
        ? "Watch the attached media and help me analyze or fix what's happening."
        : attachments.length > 1
          ? "Review these attached screenshots and help me build or fix this."
          : "Describe this screenshot and help me fix it.";
    onSendMessage(
      content || defaultPrompt,
      attachments.length > 0 ? attachments : undefined,
      overrideTarget
    );
    setInput("");
    setAttachments([]);
    setMediaNotice(null);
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
                      {msg.attachments && msg.attachments.length > 0 ? (
                        <div
                          className={`mb-2.5 grid gap-2 ${
                            msg.attachments.length === 1
                              ? "grid-cols-1"
                              : msg.attachments.length === 2
                                ? "grid-cols-2"
                                : "grid-cols-2 sm:grid-cols-3"
                          }`}
                        >
                          {msg.attachments.map((att, aIdx) =>
                            att.kind === "video" ? (
                              att.previewUrl ? (
                                <video
                                  key={att.id || `${msg.id}-att-${aIdx}`}
                                  src={att.previewUrl}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="max-h-60 w-full rounded-lg border border-blue-400/25 bg-[#060D1A] object-contain"
                                />
                              ) : (
                                <div
                                  key={att.id || `${msg.id}-att-${aIdx}`}
                                  className="flex items-center gap-2 rounded-lg border border-blue-400/20 bg-[#0D1E3D] px-3 py-2 text-[12px] text-slate-200"
                                >
                                  <Film className="h-4 w-4 shrink-0 text-sky-300" />
                                  <span className="truncate">{att.name}</span>
                                </div>
                              )
                            ) : att.previewUrl ? (
                              <button
                                key={att.id || `${msg.id}-att-${aIdx}`}
                                type="button"
                                onClick={() => setLightboxMedia(att)}
                                className="group relative overflow-hidden rounded-lg border border-blue-400/20 bg-[#060D1A] text-left cursor-pointer"
                                title={`View ${att.name}`}
                              >
                                <img
                                  src={att.previewUrl}
                                  alt={att.name}
                                  className={`w-full object-cover transition-transform duration-150 group-hover:scale-[1.03] ${
                                    msg.attachments && msg.attachments.length === 1
                                      ? "max-h-64 object-contain"
                                      : "h-32 sm:h-36"
                                  }`}
                                />
                              </button>
                            ) : (
                              <div
                                key={att.id || `${msg.id}-att-${aIdx}`}
                                className="flex items-center gap-2 rounded-lg border border-blue-400/20 bg-[#0D1E3D] px-3 py-2 text-[12px] text-slate-200"
                              >
                                <Paperclip className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                                <span className="truncate">{att.name}</span>
                              </div>
                            )
                          )}
                        </div>
                      ) : (
                        msg.image && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightboxMedia({
                                kind: "image",
                                name: msg.image!.name,
                                mime: msg.image!.mime,
                                previewUrl: msg.image!.previewUrl,
                              })
                            }
                            className="mb-2.5 block overflow-hidden rounded-lg border border-blue-400/20 cursor-pointer"
                          >
                            <img
                              src={msg.image.previewUrl}
                              alt={msg.image.name}
                              className="max-h-56 object-contain"
                            />
                          </button>
                        )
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
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!dragOver) setDragOver(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget === e.target) setDragOver(false);
            }}
            onDrop={handleDrop}
            className={`sp-composer-shadow rounded-[20px] px-4 pb-2.5 pt-3.5 backdrop-blur-md transition-all ${
              dragOver
                ? "border border-dashed border-sky-400 bg-[#0F2347]/95 ring-2 ring-sky-500/30"
                : "bg-[#0B162B]/95"
            }`}
          >
            {dragOver && (
              <div className="mb-2.5 flex items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/10 py-3 text-[12.5px] font-medium text-sky-200">
                <Upload className="h-4 w-4" />
                Drop photos or videos to attach (up to {MAX_ATTACHMENTS})
              </div>
            )}

            {(attachments.length > 0 || processingMedia) && (
              <div className="mb-2.5 rounded-xl border border-[#1E355E] bg-[#0F1F3A] p-2.5">
                <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">
                    {processingMedia
                      ? "Loading media..."
                      : `${attachments.length} of ${MAX_ATTACHMENTS} attached`}
                  </span>
                  {attachments.length > 1 && (
                    <button
                      type="button"
                      onClick={handleClearAttachments}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="group relative flex w-[132px] flex-col overflow-hidden rounded-lg border border-[#243E6C] bg-[#081326]"
                    >
                      <button
                        type="button"
                        onClick={() => handleRemoveAttachment(att.id)}
                        className="absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-[#060D1A]/85 text-slate-200 transition-colors hover:bg-red-500 hover:text-white cursor-pointer"
                        aria-label={`Remove ${att.name}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                      {att.kind === "video" ? (
                        <div className="relative h-16 w-full bg-[#060D1A]">
                          <video
                            src={att.previewUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-[#060D1A]">
                              <Play className="ml-0.5 h-3 w-3 fill-current" />
                            </span>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setLightboxMedia(att)}
                          className="block h-16 w-full overflow-hidden bg-[#060D1A] cursor-pointer"
                        >
                          <img
                            src={att.previewUrl}
                            alt={att.name}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      )}
                      <div className="px-1.5 py-1">
                        <div className="truncate text-[10.5px] font-medium text-slate-200">
                          {att.name}
                        </div>
                        <div className="flex items-center justify-between text-[9.5px] text-slate-400">
                          <span className="uppercase">{att.kind}</span>
                          <span>{formatFileSize(att.size)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                  {attachments.length < MAX_ATTACHMENTS && (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex h-[94px] w-[76px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#2A497D] bg-[#09162B] text-[10.5px] font-medium text-slate-400 transition-colors hover:border-blue-400 hover:text-sky-300 cursor-pointer"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Add more</span>
                    </button>
                  )}
                </div>
                {hasVideoAttached && selectedProvider !== "google" && (
                  <p className="mt-2 text-[11px] text-amber-300/90">
                    Direct video analysis works natively with Google Gemini. Switch models to Gemini for full video understanding.
                  </p>
                )}
              </div>
            )}

            {mediaNotice && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 py-1.5 text-[11.5px] text-amber-200">
                <span>{mediaNotice}</span>
                <button
                  type="button"
                  onClick={() => setMediaNotice(null)}
                  className="text-amber-300 hover:text-white cursor-pointer"
                  aria-label="Dismiss notice"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => handleTextareaChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handleComposerPaste}
              placeholder="Ask SnowPilot anything, or drop photos & videos from Roblox Studio or Blender..."
              className="max-h-[180px] min-h-[28px] w-full resize-none bg-transparent text-[14.5px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {/* Left Controls: Attach + Target Mode */}
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  title="Attach multiple photos or videos (up to 6)"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-slate-400 transition-colors hover:bg-[#142544] hover:text-slate-100 cursor-pointer"
                >
                  <Paperclip className="h-4 w-4" />
                  <span className="hidden text-[12px] font-medium sm:inline">
                    {attachments.length > 0 ? `${attachments.length}/${MAX_ATTACHMENTS}` : "Media"}
                  </span>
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
                  disabled={
                    sending ||
                    processingMedia ||
                    outOfCredits ||
                    (!input.trim() && attachments.length === 0)
                  }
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

      {/* Photo Lightbox Preview */}
      {lightboxMedia && lightboxMedia.previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full border border-[#243E6C] bg-[#0B162B] text-slate-200 hover:bg-[#162C52] cursor-pointer"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxMedia.previewUrl}
              alt={lightboxMedia.name}
              className="max-h-[82vh] rounded-xl border border-[#243E6C] object-contain"
            />
            <p className="mt-2 truncate text-center text-[12px] text-slate-300">
              {lightboxMedia.name}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
