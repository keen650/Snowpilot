import React, { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { ProviderId, ProviderKeyConfig } from "../types.ts";
import { PROVIDERS } from "../data/providers.ts";

export interface ApiKeysGridProps {
  serverGeminiConfigured: boolean;
  providerConfigs: Partial<Record<ProviderId, ProviderKeyConfig>>;
  selectedProvider: ProviderId;
  onUpdateConfig: (provider: ProviderId, config: ProviderKeyConfig | null) => void;
  onSelectActive: (provider: ProviderId, model: string) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
  columns?: 1 | 2;
}

export const ApiKeysGrid: React.FC<ApiKeysGridProps> = ({
  serverGeminiConfigured,
  providerConfigs,
  selectedProvider,
  onUpdateConfig,
  onSelectActive,
  onNotify,
  columns = 2,
}) => {
  const [draftKeys, setDraftKeys] = useState<Partial<Record<ProviderId, string>>>({});
  const [showKey, setShowKey] = useState<Partial<Record<ProviderId, boolean>>>({});
  const [testing, setTesting] = useState<ProviderId | null>(null);

  const handleSaveAndTest = async (providerId: ProviderId) => {
    const meta = PROVIDERS.find((p) => p.id === providerId)!;
    const existing = providerConfigs[providerId];
    const entered = (draftKeys[providerId] ?? existing?.apiKey ?? "").trim();
    const model = existing?.model || meta.defaultModel;
    const rememberLocal = existing?.rememberLocal ?? false;

    if (providerId !== "google" && !entered) {
      onNotify(`Paste your ${meta.name} API key first.`, "error");
      return;
    }

    setTesting(providerId);
    try {
      const resp = await fetch("/api/providers/test", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(entered ? { "x-provider-key": entered } : {}),
        },
        body: JSON.stringify({ provider: providerId, model }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        onUpdateConfig(providerId, {
          apiKey: entered,
          model,
          rememberLocal,
          connected: false,
          lastError: json.error || "Verification failed.",
        });
        onNotify(json.error || `Could not verify ${meta.name}.`, "error");
        return;
      }

      onUpdateConfig(providerId, {
        apiKey: entered,
        model,
        rememberLocal,
        connected: true,
        verifiedAt: Date.now(),
        lastError: undefined,
      });
      setDraftKeys((prev) => ({ ...prev, [providerId]: "" }));
      onSelectActive(providerId, model);
      onNotify(json.message || `${meta.name} connected!`, "success");
    } catch {
      onNotify("Could not reach SnowPilot server to test that key.", "error");
    } finally {
      setTesting(null);
    }
  };

  const handleQuickSave = (providerId: ProviderId) => {
    const meta = PROVIDERS.find((p) => p.id === providerId)!;
    const existing = providerConfigs[providerId];
    const entered = (draftKeys[providerId] ?? existing?.apiKey ?? "").trim();
    if (!entered) {
      onNotify(`Paste a ${meta.name} API key before saving.`, "error");
      return;
    }
    const model = existing?.model || meta.defaultModel;
    onUpdateConfig(providerId, {
      apiKey: entered,
      model,
      rememberLocal: existing?.rememberLocal ?? false,
      connected: true,
      lastError: undefined,
    });
    setDraftKeys((prev) => ({ ...prev, [providerId]: "" }));
    onNotify(`${meta.name} key saved for this session.`, "success");
  };

  const maskKey = (k?: string) => {
    if (!k) return "";
    if (k.length <= 10) return "••••••••";
    return `${k.slice(0, 5)}••••••${k.slice(-4)}`;
  };

  return (
    <div className={columns === 2 ? "grid grid-cols-1 gap-4 lg:grid-cols-2" : "grid grid-cols-1 gap-4"}>
      {PROVIDERS.map((meta) => {
        const cfg = providerConfigs[meta.id];
            const hasPersonalKey = Boolean(cfg?.apiKey?.trim());
            const isActive = selectedProvider === meta.id;
            const usingServerGemini = meta.id === "google" && !hasPersonalKey && serverGeminiConfigured;
            const isConnected = hasPersonalKey || usingServerGemini;
            const draftVal = draftKeys[meta.id] ?? "";
            const isVisible = Boolean(showKey[meta.id]);

            return (
              <div
                key={meta.id}
                className={`flex flex-col rounded-2xl border bg-[#0B162B] p-5 transition-colors ${
                  isActive ? "border-blue-500/55" : "border-[#192C4E]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: isConnected ? meta.accent : "#334155" }}
                      />
                      <h2 className="text-[15.5px] font-semibold text-white">{meta.name}</h2>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-snug text-slate-400">
                      {meta.description}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-[12px]">
                    {usingServerGemini ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Server ready
                      </span>
                    ) : hasPersonalKey ? (
                      <span className="inline-flex items-center gap-1 text-sky-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Connected
                      </span>
                    ) : (
                      <span className="text-slate-500">Not connected</span>
                    )}
                  </div>
                </div>

                {/* Default Model Select + Custom ID */}
                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <label className="font-medium text-slate-400">Default model</label>
                    <span className="font-mono text-[11px] text-slate-500">
                      {meta.models.length} presets
                    </span>
                  </div>
                  <select
                    value={
                      meta.models.some((m) => m.id === (cfg?.model || meta.defaultModel))
                        ? cfg?.model || meta.defaultModel
                        : "__custom__"
                    }
                    onChange={(e) => {
                      const nextModel =
                        e.target.value === "__custom__" ? cfg?.model || meta.defaultModel : e.target.value;
                      onUpdateConfig(meta.id, {
                        apiKey: cfg?.apiKey || "",
                        model: nextModel,
                        rememberLocal: cfg?.rememberLocal ?? false,
                        connected: cfg?.connected,
                        verifiedAt: cfg?.verifiedAt,
                      });
                      if (isActive) onSelectActive(meta.id, nextModel);
                    }}
                    className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 text-[13px] text-slate-100 focus:border-blue-500 focus:outline-none"
                  >
                    {meta.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} — {m.id}
                      </option>
                    ))}
                    <option value="__custom__">Custom model ID...</option>
                  </select>
                  <input
                    type="text"
                    value={cfg?.model || ""}
                    onChange={(e) => {
                      const nextModel = e.target.value.trim();
                      onUpdateConfig(meta.id, {
                        apiKey: cfg?.apiKey || "",
                        model: nextModel || meta.defaultModel,
                        rememberLocal: cfg?.rememberLocal ?? false,
                        connected: cfg?.connected,
                        verifiedAt: cfg?.verifiedAt,
                      });
                      if (isActive && nextModel) onSelectActive(meta.id, nextModel);
                    }}
                    placeholder={`Or type any model ID (default: ${meta.defaultModel})`}
                    className="mt-1.5 w-full rounded-lg border border-[#162848] bg-[#07101F] px-3 py-1.5 font-mono text-[11.5px] text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                {/* API Key Input */}
                <div className="mt-3.5">
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <label className="font-medium text-slate-400">API key</label>
                    <a
                      href={meta.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                    >
                      Get key
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type={isVisible ? "text" : "password"}
                      value={draftVal}
                      onChange={(e) =>
                        setDraftKeys((prev) => ({ ...prev, [meta.id]: e.target.value }))
                      }
                      placeholder={
                        hasPersonalKey
                          ? `Saved: ${maskKey(cfg?.apiKey)}`
                          : usingServerGemini
                            ? "Optional personal key (overrides server key)"
                            : meta.placeholder
                      }
                      autoComplete="off"
                      className="w-full rounded-lg border border-[#1E355E] bg-[#081121] py-2 pl-9 pr-10 font-mono text-[12.5px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowKey((prev) => ({ ...prev, [meta.id]: !prev[meta.id] }))
                      }
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-200 cursor-pointer"
                      aria-label={isVisible ? "Hide key" : "Show key"}
                    >
                      {isVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {cfg?.lastError && (
                  <p className="mt-2.5 text-[12px] text-red-400">{cfg.lastError}</p>
                )}

                {/* Remember on device toggle */}
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] text-slate-400">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg?.rememberLocal)}
                    onChange={(e) =>
                      onUpdateConfig(meta.id, {
                        apiKey: cfg?.apiKey || draftVal.trim(),
                        model: cfg?.model || meta.defaultModel,
                        rememberLocal: e.target.checked,
                        connected: cfg?.connected,
                        verifiedAt: cfg?.verifiedAt,
                      })
                    }
                    className="h-3.5 w-3.5 rounded border-[#284577] bg-[#081121] accent-blue-500"
                  />
                  <span>Remember key in this browser</span>
                </label>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-[#162848]">
                  <button
                    type="button"
                    disabled={testing === meta.id}
                    onClick={() => handleSaveAndTest(meta.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {testing === meta.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {testing === meta.id ? "Testing..." : "Test & Connect"}
                  </button>

                  {draftVal.trim() && (
                    <button
                      type="button"
                      onClick={() => handleQuickSave(meta.id)}
                      className="rounded-lg border border-[#234070] px-3 py-1.5 text-[12.5px] font-medium text-slate-200 hover:bg-[#132544] whitespace-nowrap cursor-pointer"
                    >
                      Save
                    </button>
                  )}

                  {isConnected && !isActive && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectActive(meta.id, cfg?.model || meta.defaultModel);
                        onNotify(`Switched active AI to ${meta.name}.`, "info");
                      }}
                      className="rounded-lg border border-[#234070] px-3 py-1.5 text-[12.5px] font-medium text-sky-300 hover:bg-[#132544] whitespace-nowrap cursor-pointer"
                    >
                      Use in Chat
                    </button>
                  )}

                  {isActive && (
                    <span className="ml-auto text-[12px] font-medium text-sky-400">
                      Active in chat
                    </span>
                  )}

                  {hasPersonalKey && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateConfig(meta.id, null);
                        setDraftKeys((prev) => ({ ...prev, [meta.id]: "" }));
                        onNotify(`Removed ${meta.name} key.`, "info");
                      }}
                      title="Remove saved key"
                      className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] text-slate-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
      })}
    </div>
  );
};

export const ProvidersView: React.FC<Omit<ApiKeysGridProps, "columns">> = (props) => {
  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl sp-fade-up">
        <div className="flex flex-col justify-between gap-4 border-b border-[#162848] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-white">
              AI Accounts &amp; API Keys
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-slate-400">
              Connect your own API key to chat with Gemini, GPT, Claude, Groq, DeepSeek, or OpenRouter. Requests always pass through the SnowPilot server proxy.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[12px] text-slate-400">
            <ShieldCheck className="h-4 w-4 text-blue-400" />
            <span>Session-only by default</span>
          </div>
        </div>

        <div className="mt-6">
          <ApiKeysGrid {...props} columns={2} />
        </div>
      </div>
    </div>
  );
};
