import React from "react";
import { Download, Gift, Rocket, RotateCcw, ShieldCheck } from "lucide-react";
import type {
  AppSettings,
  ChatThread,
  CreditWallet,
  DailyUsage,
  ProviderId,
  ProviderKeyConfig,
  ReasoningLevel,
  TargetTool,
} from "../types.ts";
import { PROVIDER_MAP } from "../data/providers.ts";
import { todayKey } from "../utils/storage.ts";
import { ApiKeysGrid } from "./ProvidersView.tsx";
import { SettingsDesktopAppCard } from "./PWAControls.tsx";

interface DashboardViewProps {
  usage: Record<string, DailyUsage>;
  chats: ChatThread[];
  connectedCount: number;
  selectedProvider: ProviderId;
  wallet: CreditWallet;
  isOwnerFree?: boolean;
  isSignedInOwner?: boolean;
  onOpenPromo: () => void;
  onOpenPushUpdate?: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  usage,
  chats,
  connectedCount,
  selectedProvider,
  wallet,
  isOwnerFree = false,
  isSignedInOwner = false,
  onOpenPromo,
  onOpenPushUpdate,
}) => {
  const days = Array.from({ length: 14 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - idx));
    const key = todayKey(d);
    const row = usage[key] || { date: key, messages: 0, scripts: 0, robloxCalls: 0, blenderCalls: 0 };
    return {
      key,
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      ...row,
    };
  });

  const totalMsgs = days.reduce((s, d) => s + d.messages, 0);
  const totalScripts = days.reduce((s, d) => s + d.scripts, 0);
  const totalBridge = days.reduce((s, d) => s + d.robloxCalls + d.blenderCalls, 0);
  const maxMsgs = Math.max(4, ...days.map((d) => d.messages));

  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl sp-fade-up">
        <div className="border-b border-[#162848] pb-6">
          <h1 className="text-[24px] font-semibold tracking-tight text-white">
            Usage Dashboard
          </h1>
          <p className="mt-1.5 text-[14px] text-slate-400">
            Local 14-day activity for your chats, generated scripts, and Roblox/Blender bridge actions.
          </p>
        </div>

        {/* Free AI Credits & Promo Codes Card */}
        <div className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-[#1E355E] bg-[#0B162B] p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 text-sky-400">
              <Gift className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-semibold text-white">
                  {isOwnerFree ? "Unlimited Free Access" : "Shared Device Allowance"}
                </h2>
                <span
                  className={`font-mono text-[14px] font-semibold tabular-nums ${
                    isOwnerFree ? "text-emerald-400" : "text-sky-400"
                  }`}
                >
                  {isOwnerFree ? "∞ Unlimited" : `${wallet.credits} left`}
                </span>
                {wallet.deviceTag && (
                  <span className="font-mono text-[12px] text-slate-400">
                    · {wallet.deviceTag}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[12.5px] text-slate-400">
                {isOwnerFree
                  ? "Unlimited AI access is active. Replies use 0 credits."
                  : "Shared across browsers on this hashed device ID. Claim a Discord crate or redeem a hidden code for 10–15 credits."}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isSignedInOwner && onOpenPushUpdate && (
              <button
                type="button"
                onClick={onOpenPushUpdate}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-[13px] font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              >
                <Rocket className="h-4 w-4 text-sky-300" />
                Push Update
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPromo}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 cursor-pointer"
            >
              <Gift className="h-4 w-4" />
              {isOwnerFree ? "Owner Plan & Codes" : "Redeem Promo Code"}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
            <div className="text-[12px] text-slate-400">Messages (14 days)</div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-white tabular-nums">
              {totalMsgs}
            </div>
          </div>
          <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
            <div className="text-[12px] text-slate-400">Scripts generated</div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-sky-400 tabular-nums">
              {totalScripts}
            </div>
          </div>
          <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
            <div className="text-[12px] text-slate-400">Bridge actions</div>
            <div className="mt-2 font-mono text-[26px] font-semibold text-white tabular-nums">
              {totalBridge}
            </div>
          </div>
          <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
            <div className="text-[12px] text-slate-400">Active AI provider</div>
            <div className="mt-2 truncate text-[19px] font-semibold text-white">
              {PROVIDER_MAP[selectedProvider].shortName}
            </div>
            <div className="mt-0.5 text-[12px] text-slate-400 tabular-nums">
              {connectedCount} ready · {chats.length} chats
            </div>
          </div>
        </div>

        {/* 14-day bar chart */}
        <div className="mt-6 rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-white">Daily Messages</h2>
            <span className="text-[12px] text-slate-400">Last 14 days</span>
          </div>
          <div className="mt-6 flex h-44 items-end gap-2">
            {days.map((d) => {
              const pct = d.messages === 0 ? 4 : Math.max(10, Math.round((d.messages / maxMsgs) * 100));
              return (
                <div key={d.key} className="group flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-36 w-full items-end">
                    <div
                      title={`${d.label}: ${d.messages} messages`}
                      className={`w-full rounded-t-md transition-all ${
                        d.messages > 0
                          ? "bg-blue-500 hover:bg-sky-400"
                          : "bg-[#132544]"
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="hidden font-mono text-[10px] text-slate-500 sm:block">
                    {d.key.slice(8)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface SettingsViewProps {
  settings: AppSettings;
  serverGeminiConfigured: boolean;
  providerConfigs: Partial<Record<ProviderId, ProviderKeyConfig>>;
  selectedProvider: ProviderId;
  onUpdateConfig: (provider: ProviderId, config: ProviderKeyConfig | null) => void;
  onSelectActive: (provider: ProviderId, model: string) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
  onUpdateSettings: (next: AppSettings) => void;
  onExportWorkspace: () => void;
  onResetWorkspace: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  serverGeminiConfigured,
  providerConfigs,
  selectedProvider,
  onUpdateConfig,
  onSelectActive,
  onNotify,
  onUpdateSettings,
  onExportWorkspace,
  onResetWorkspace,
}) => {
  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl sp-fade-up">
        <div className="flex flex-col justify-between gap-4 border-b border-[#162848] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-white">Settings</h1>
            <p className="mt-1.5 text-[14px] text-slate-400">
              Manage your AI provider API keys, script generation preferences, and saved workspace data.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[12px] text-slate-400">
            <ShieldCheck className="h-4 w-4 text-blue-400" />
            <span>Keys stay session-only unless remembered</span>
          </div>
        </div>

        <div className="mt-6 space-y-6">
          <SettingsDesktopAppCard onNotify={onNotify} />

          <section className="space-y-3">
            <div>
              <h2 className="text-[16px] font-semibold text-white">
                AI Provider API Keys
              </h2>
              <p className="mt-0.5 text-[13px] text-slate-400">
                Securely enter and test keys for Gemini, GPT (OpenAI), Claude (Anthropic), Groq, DeepSeek, or OpenRouter. Requests are proxied through the server.
              </p>
            </div>
            <ApiKeysGrid
              serverGeminiConfigured={serverGeminiConfigured}
              providerConfigs={providerConfigs}
              selectedProvider={selectedProvider}
              onUpdateConfig={onUpdateConfig}
              onSelectActive={onSelectActive}
              onNotify={onNotify}
              columns={2}
            />
          </section>

          <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6 space-y-4">
            <h2 className="text-[15px] font-semibold text-white">AI Response Style</h2>

            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <div className="text-[13.5px] font-medium text-slate-200">
                  Short, beginner-friendly explanations
                </div>
                <div className="text-[12px] text-slate-400">
                  Keep answers concise and end with one quick thing to test.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.beginnerFriendly}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, beginnerFriendly: e.target.checked })
                }
                className="h-4 w-4 accent-blue-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-[#162848] pt-4">
              <div>
                <div className="text-[13.5px] font-medium text-slate-200">
                  Safe undo-friendly scripts
                </div>
                <div className="text-[12px] text-slate-400">
                  Prefer scripts that work cleanly with Ctrl+Z in Roblox Studio and Blender.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.includeUndoNotes}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, includeUndoNotes: e.target.checked })
                }
                className="h-4 w-4 accent-blue-500"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 border-t border-[#162848] pt-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                  Default target for new chats
                </label>
                <select
                  value={settings.defaultTarget}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      defaultTarget: e.target.value as TargetTool,
                    })
                  }
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 text-[13px] text-white"
                >
                  <option value="auto">Auto</option>
                  <option value="roblox">Roblox Studio</option>
                  <option value="blender">Blender 3D</option>
                  <option value="both">Both</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                  Default reasoning level
                </label>
                <select
                  value={settings.defaultReasoning}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      defaultReasoning: e.target.value as ReasoningLevel,
                    })
                  }
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 text-[13px] text-white"
                >
                  <option value="fast">Fast</option>
                  <option value="balanced">Balanced</option>
                  <option value="deep">Deep</option>
                </select>
              </div>
            </div>

            <div className="border-t border-[#162848] pt-4">
              <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                Custom workspace instructions (optional)
              </label>
              <textarea
                rows={3}
                value={settings.customSystemPrompt}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, customSystemPrompt: e.target.value })
                }
                placeholder="e.g. Always use Knit framework patterns, or target low-poly mobile performance..."
                className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3.5 py-2.5 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
            <h2 className="text-[15px] font-semibold text-white">Local Data</h2>
            <p className="mt-1 text-[13px] text-slate-400">
              Your projects, chat history, and usage metrics are saved locally in this browser.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportWorkspace}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-4 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export Projects JSON
              </button>
              <button
                type="button"
                onClick={onResetWorkspace}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 px-4 py-2 text-[13px] font-medium text-red-300 hover:bg-red-500/15 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Reset Chats &amp; Projects
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
