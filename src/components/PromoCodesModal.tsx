import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Gift,
  Link2,
  Loader2,
  Package,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { CrateSummary, CreditWallet } from "../types.ts";
import {
  findPromoCode,
  isOwnerEmail,
  MAX_CODE_CREDITS,
  MIN_CODE_CREDITS,
  normalizePromoCode,
  REASONING_CREDIT_COST,
  type PromoCodeDef,
} from "../data/promoCodes.ts";
import { getCurrentIdToken } from "../utils/googleDocsAuth.ts";
import { getHardwareIdHash } from "../utils/hardwareId.ts";
import { loadCustomPromoCodes, saveCustomPromoCodes } from "../utils/storage.ts";

interface PromoCodesModalProps {
  open: boolean;
  initialTab?: "redeem" | "crates";
  wallet: CreditWallet;
  isOwnerFree: boolean;
  signedInEmail: string | null;
  onOwnerSignIn: () => void;
  onOwnerSignOut: () => void;
  onClose: () => void;
  onRedeem: (code: string, credits: number, unlimited?: boolean) => void;
  onSyncWallet: (wallet: Partial<CreditWallet>) => void;
  onPreviewCrate: (crateId: string) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

function getShareOrigin(): string {
  if (typeof window === "undefined") return "";
  const origin = window.location.origin;
  if (origin.includes("://ais-dev-")) {
    return origin.replace("://ais-dev-", "://ais-pre-");
  }
  return origin;
}

export const PromoCodesModal: React.FC<PromoCodesModalProps> = ({
  open,
  initialTab = "redeem",
  wallet,
  isOwnerFree,
  signedInEmail,
  onOwnerSignIn,
  onOwnerSignOut,
  onClose,
  onRedeem,
  onSyncWallet,
  onPreviewCrate,
  onNotify,
}) => {
  const [tab, setTab] = useState<"redeem" | "crates">(initialTab);
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [customCodes, setCustomCodes] = useState<PromoCodeDef[]>(() => loadCustomPromoCodes());
  const [genMode, setGenMode] = useState<"random" | number>("random");
  const [generatingCode, setGeneratingCode] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Discord Crates state (owner-only)
  const [crates, setCrates] = useState<CrateSummary[]>([]);
  const [loadingCrates, setLoadingCrates] = useState(false);
  const [creatingCrate, setCreatingCrate] = useState(false);
  const [crateTitle, setCrateTitle] = useState("Discord Credit Drop");
  const [crateMaxClaims, setCrateMaxClaims] = useState(5);
  const [crateRewardMode, setCrateRewardMode] = useState<"random" | number>("random");
  const [crateError, setCrateError] = useState<string | null>(null);

  const isSignedInOwner = isOwnerEmail(signedInEmail);
  const isDevOrigin = typeof window !== "undefined" && window.location.origin.includes("://ais-dev-");

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setFeedback(null);
    }
  }, [open, initialTab]);

  const fetchCrates = useCallback(async () => {
    if (!isSignedInOwner) return;
    setLoadingCrates(true);
    setCrateError(null);
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error("Sign in with Google to manage Discord crates.");
      const resp = await fetch("/api/crates", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || "Could not load crates.");
      setCrates(Array.isArray(json.crates) ? json.crates : []);
    } catch (err: unknown) {
      setCrateError((err as Error)?.message || "Could not load crates.");
    } finally {
      setLoadingCrates(false);
    }
  }, [isSignedInOwner]);

  useEffect(() => {
    if (open && tab === "crates" && isSignedInOwner) {
      fetchCrates();
    }
  }, [open, tab, isSignedInOwner, fetchCrates]);

  if (!open) return null;

  const copyText = async (key: string, text: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      onNotify(successMessage, "success");
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onNotify("Could not copy automatically.", "error");
    }
  };

  const handleGenerate = async () => {
    if (generatingCode) return;
    setGeneratingCode(true);
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error("Sign in with Google first.");
      const resp = await fetch("/api/promo/create", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(genMode === "random" ? {} : { credits: genMode }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.code) {
        throw new Error(json?.error || "Could not generate code.");
      }
      const def: PromoCodeDef = {
        code: String(json.code),
        credits: Number(json.credits),
        label: `Drop +${json.credits}`,
      };
      const next = [def, ...customCodes].slice(0, 20);
      setCustomCodes(next);
      saveCustomPromoCodes(next);
      onNotify(`Generated ${def.code} (+${def.credits} credits).`, "success");
    } catch (err: unknown) {
      onNotify((err as Error)?.message || "Could not generate code.", "error");
    } finally {
      setGeneratingCode(false);
    }
  };

  const handleCreateCrate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedInOwner || creatingCrate) return;
    setCreatingCrate(true);
    setCrateError(null);
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error("Sign in with the owner Google account first.");
      const minCredits = crateRewardMode === "random" ? MIN_CODE_CREDITS : crateRewardMode;
      const maxCredits = crateRewardMode === "random" ? MAX_CODE_CREDITS : crateRewardMode;
      const resp = await fetch("/api/crates", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: crateTitle.trim() || "Discord Credit Drop",
          maxClaims: Math.max(1, Math.min(100, Math.floor(crateMaxClaims || 5))),
          minCredits,
          maxCredits,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.crate) {
        throw new Error(json?.error || "Could not create crate.");
      }
      const created = json.crate as CrateSummary;
      setCrates((prev) => [created, ...prev]);
      onNotify(`Created Discord crate "${created.title}" (${created.maxClaims} claims).`, "success");
    } catch (err: unknown) {
      setCrateError((err as Error)?.message || "Could not create crate.");
    } finally {
      setCreatingCrate(false);
    }
  };

  const handleCloseCrate = async (crateId: string) => {
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error("Sign in with Google first.");
      const resp = await fetch(`/api/crates/${encodeURIComponent(crateId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || "Could not close crate.");
      setCrates((prev) => prev.map((c) => (c.id === crateId ? { ...c, closed: true } : c)));
      onNotify("Crate closed.", "info");
    } catch (err: unknown) {
      onNotify((err as Error)?.message || "Could not close crate.", "error");
    }
  };

  const buildCrateUrl = (crateId: string) => `${getShareOrigin()}/?crate=${crateId}`;

  const buildDiscordPost = (crate: CrateSummary) => {
    const rewardText =
      crate.minCredits === crate.maxCredits
        ? `${crate.minCredits} free AI credits`
        : `${crate.minCredits}–${crate.maxCredits} random AI credits`;
    return [
      `**SnowPilot Credit Crate: ${crate.title}**`,
      `${crate.remaining}/${crate.maxClaims} claims available · ${rewardText} per code`,
      `Claim yours first to reveal a randomized SP- code:`,
      buildCrateUrl(crate.id),
    ].join("\n");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleaned = normalizePromoCode(input);
    if (!cleaned) {
      setFeedback({ type: "error", text: "Enter a code first." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      // Check server-enforced crate codes and hidden bonus codes under hashed hardware ID
      const [hwHash, idToken] = await Promise.all([getHardwareIdHash(), getCurrentIdToken()]);
      const resp = await fetch("/api/promo/redeem", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(hwHash ? { "x-device-hash": hwHash } : {}),
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ code: input.trim() }),
      });
      const json = await resp.json();
      if (json?.wallet) onSyncWallet(json.wallet);

      if (json?.found) {
        if (!resp.ok || !json.ok) {
          setFeedback({
            type: "error",
            text: String(json?.error || "That code has already been redeemed."),
          });
          return;
        }
        const credits = json.unlimited
          ? 0
          : Math.max(MIN_CODE_CREDITS, Math.min(MAX_CODE_CREDITS, Number(json.credits)));
        if (!json.wallet) onRedeem(String(json.code), credits, Boolean(json.unlimited));
        setInput("");
        const msg = json.unlimited
          ? `Redeemed ${json.code}! Unlimited free AI is now unlocked on this device.`
          : `Redeemed ${json.code}! +${credits} free AI credits added to your shared allowance.`;
        setFeedback({ type: "success", text: msg });
        onNotify(msg, "success");
        return;
      }

      // Fallback to owner custom local codes only if not found on server
      const promo = findPromoCode(cleaned, customCodes);
      if (!promo) {
        setFeedback({
          type: "error",
          text: `Code "${input.trim().toUpperCase()}" isn't valid or has already been used.`,
        });
        return;
      }

      if (wallet.redeemedCodes.includes(promo.code)) {
        setFeedback({
          type: "error",
          text: `${promo.code} was already redeemed on this browser.`,
        });
        return;
      }

      onRedeem(promo.code, promo.credits, promo.unlimited);
      setInput("");
      const msg = promo.unlimited
        ? `Redeemed ${promo.code}! Unlimited free AI is now unlocked on this browser.`
        : `Redeemed ${promo.code}! +${promo.credits} free AI credits added.`;
      setFeedback({ type: "success", text: msg });
      onNotify(msg, "success");
    } catch {
      setFeedback({
        type: "error",
        text: "Could not verify that code right now. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Free AI Credits and Discord Crates"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#1E355E] bg-[#0B162B] shadow-2xl sp-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#162848] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-sky-400">
              {tab === "crates" ? <Package className="h-5 w-5" /> : <Gift className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-white">
                {tab === "crates" ? "Discord Credit Crates" : "Credits & Redeem Code"}
              </h2>
              <p className="text-[12.5px] text-slate-400">
                {tab === "crates"
                  ? "Drop a crate link in Discord · 10–15 credits per code"
                  : "Codes are hidden — claim a Discord crate drop for credits"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#132544] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 border-b border-[#162848] bg-[#081121] px-6 py-2">
          <button
            type="button"
            onClick={() => setTab("redeem")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
              tab === "redeem"
                ? "bg-blue-600 text-white"
                : "text-slate-400 hover:bg-[#12223E] hover:text-white"
            }`}
          >
            <Gift className="h-3.5 w-3.5" />
            Redeem Code
          </button>
          <button
            type="button"
            onClick={() => setTab("crates")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
              tab === "crates"
                ? "bg-blue-600 text-white"
                : "text-slate-400 hover:bg-[#12223E] hover:text-white"
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            Discord Crates
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {tab === "redeem" ? (
            <>
              {/* Current Balance */}
              <div className="flex items-center justify-between rounded-xl border border-[#1A315A] bg-[#081121] px-4 py-3.5">
                <div>
                  <div className="text-[11.5px] text-slate-400">
                    {isOwnerFree ? "Unlimited Access" : "Shared Device Allowance"}
                    {wallet.deviceTag ? (
                      <span className="ml-1.5 font-mono text-sky-400/90">· {wallet.deviceTag}</span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 font-mono text-[26px] font-semibold text-white tabular-nums">
                    {isOwnerFree ? (
                      <span className="text-emerald-400">∞ Unlimited</span>
                    ) : (
                      <>
                        {wallet.credits}
                        <span className="ml-1.5 font-sans text-[13px] font-normal text-slate-400">
                          credits
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-right text-[11.5px] text-slate-400 tabular-nums">
                  {isOwnerFree ? (
                    <div className="text-emerald-400">0 credits used</div>
                  ) : (
                    <>
                      <div>Fast: {REASONING_CREDIT_COST.fast} credit</div>
                      <div>Balanced: {REASONING_CREDIT_COST.balanced} credits</div>
                      <div>Deep: {REASONING_CREDIT_COST.deep} credits</div>
                    </>
                  )}
                </div>
              </div>

              {/* Redeem Form — no codes listed or hinted */}
              <form onSubmit={handleSubmit} className="mt-5">
                <label className="mb-1.5 block text-[12px] font-medium text-slate-300">
                  Enter a secret or Discord crate code
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    placeholder="Enter SP-XXXXXXXX"
                    className="min-w-0 flex-1 rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 font-mono text-[13px] uppercase text-white placeholder:font-sans placeholder:normal-case placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Redeem
                  </button>
                </div>

                {feedback && (
                  <p
                    className={`mt-2 text-[12px] ${
                      feedback.type === "success" ? "text-emerald-400" : "text-red-300"
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}
              </form>

              <div className="mt-5 rounded-xl border border-[#162848] bg-[#081121] px-4 py-3 text-[12px] leading-relaxed text-slate-400">
                Promo codes are hidden and worth <span className="font-medium text-slate-200">10–15 free AI credits</span> each. Watch Discord for credit crate drops — claiming a crate reveals a randomized one-time code just for you.
              </div>
            </>
          ) : (
            <div className="space-y-5">
              {!isSignedInOwner ? (
                <div className="rounded-xl border border-[#1E355E] bg-[#081121] p-5 text-center">
                  <Package className="mx-auto h-7 w-7 text-sky-400" />
                  <h3 className="mt-2.5 text-[15px] font-semibold text-white">
                    Owner access required to drop crates
                  </h3>
                  <p className="mt-1 text-[12.5px] text-slate-400">
                    Sign in with the owner Google account to create Discord credit crates and limit claims.
                  </p>
                  <button
                    type="button"
                    onClick={onOwnerSignIn}
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                </div>
              ) : (
                <>
                  {isDevOrigin && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-100">
                      Crate links automatically use your published link (<span className="font-mono">ais-pre-…</span>) so Discord members can claim them. Click <span className="font-semibold">Publish</span> after updating so your newest crates are live there.
                    </div>
                  )}

                  {/* Create Crate Form */}
                  <form
                    onSubmit={handleCreateCrate}
                    className="rounded-xl border border-[#1A315A] bg-[#081121] p-4 space-y-3"
                  >
                    <div className="text-[13px] font-semibold text-white">New Discord Crate Drop</div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11.5px] text-slate-400">Crate title</label>
                        <input
                          type="text"
                          value={crateTitle}
                          onChange={(e) => setCrateTitle(e.target.value)}
                          maxLength={60}
                          placeholder="e.g. Weekend Drop"
                          className="w-full rounded-lg border border-[#1E355E] bg-[#0B162B] px-3 py-1.5 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11.5px] text-slate-400">Max claims</label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={crateMaxClaims}
                          onChange={(e) =>
                            setCrateMaxClaims(Math.max(1, Math.min(100, Number(e.target.value) || 1)))
                          }
                          className="w-full rounded-lg border border-[#1E355E] bg-[#0B162B] px-3 py-1.5 font-mono text-[13px] text-white focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11.5px] text-slate-400">
                          Credits per code (10–15 only)
                        </label>
                        <select
                          value={String(crateRewardMode)}
                          onChange={(e) =>
                            setCrateRewardMode(
                              e.target.value === "random" ? "random" : Number(e.target.value)
                            )
                          }
                          className="w-full rounded-lg border border-[#1E355E] bg-[#0B162B] px-3 py-1.5 text-[13px] text-white focus:border-blue-500 focus:outline-none"
                        >
                          <option value="random">Random 10–15 credits</option>
                          <option value="10">10 credits</option>
                          <option value="11">11 credits</option>
                          <option value="12">12 credits</option>
                          <option value="13">13 credits</option>
                          <option value="14">14 credits</option>
                          <option value="15">15 credits</option>
                        </select>
                      </div>
                    </div>
                    {crateError && <p className="text-[12px] text-red-300">{crateError}</p>}
                    <button
                      type="submit"
                      disabled={creatingCrate}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
                    >
                      {creatingCrate ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Package className="h-4 w-4" />
                      )}
                      Create Crate &amp; Get Discord Link
                    </button>
                  </form>

                  {/* Active Crates List */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[12px] font-medium text-slate-300">
                        Your crates ({crates.length})
                      </span>
                      <button
                        type="button"
                        onClick={fetchCrates}
                        className="inline-flex items-center gap-1 text-[11.5px] text-sky-400 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${loadingCrates ? "animate-spin" : ""}`} />
                        Refresh
                      </button>
                    </div>
                    {loadingCrates && crates.length === 0 ? (
                      <div className="py-6 text-center text-[12.5px] text-slate-400">
                        Loading crates...
                      </div>
                    ) : crates.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#1E355E] py-6 text-center text-[12.5px] text-slate-500">
                        No crates dropped yet. Create one above to share in Discord.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {crates.map((c) => {
                          const isDone = c.closed || c.remaining <= 0;
                          return (
                            <div
                              key={c.id}
                              className="rounded-xl border border-[#1A315A] bg-[#081121] p-3.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="truncate text-[13.5px] font-semibold text-white">
                                      {c.title}
                                    </span>
                                    <span
                                      className={`font-mono text-[11px] ${
                                        isDone ? "text-slate-500" : "text-emerald-400"
                                      }`}
                                    >
                                      {c.closed ? "Closed" : c.remaining === 0 ? "Empty" : "Live"}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 text-[11.5px] text-slate-400 tabular-nums">
                                    {c.remaining}/{c.maxClaims} left ·{" "}
                                    {c.minCredits === c.maxCredits
                                      ? `${c.minCredits} credits`
                                      : `${c.minCredits}–${c.maxCredits} credits`}{" "}
                                    · <span className="font-mono text-slate-500">{c.id}</span>
                                  </div>
                                </div>
                                {!c.closed && (
                                  <button
                                    type="button"
                                    onClick={() => handleCloseCrate(c.id)}
                                    title="Close crate"
                                    className="rounded p-1 text-slate-500 hover:bg-[#132544] hover:text-red-300 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyText(
                                      `msg-${c.id}`,
                                      buildDiscordPost(c),
                                      "Copied Discord crate post!"
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                                >
                                  {copiedId === `msg-${c.id}` ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  Copy Discord Post
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyText(
                                      `link-${c.id}`,
                                      buildCrateUrl(c.id),
                                      "Copied crate link!"
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-[#234070] px-2.5 py-1 text-[11.5px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
                                >
                                  {copiedId === `link-${c.id}` ? (
                                    <Check className="h-3 w-3 text-emerald-400" />
                                  ) : (
                                    <Link2 className="h-3 w-3" />
                                  )}
                                  Copy Link
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onPreviewCrate(c.id);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#234070] px-2.5 py-1 text-[11.5px] font-medium text-sky-300 hover:bg-[#132544] cursor-pointer"
                                >
                                  Preview
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Quick single-code generator (strictly 10-15 credits) */}
                  <div className="border-t border-[#162848] pt-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-sky-300">
                        Quick SP- Code (10–15 credits)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={String(genMode)}
                          onChange={(e) =>
                            setGenMode(e.target.value === "random" ? "random" : Number(e.target.value))
                          }
                          className="rounded-md border border-[#1E355E] bg-[#081121] px-2 py-1 text-[11.5px] text-slate-100 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="random">Random 10–15</option>
                          <option value="10">+10</option>
                          <option value="11">+11</option>
                          <option value="12">+12</option>
                          <option value="13">+13</option>
                          <option value="14">+14</option>
                          <option value="15">+15</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleGenerate}
                          disabled={generatingCode}
                          className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
                        >
                          {generatingCode ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3 w-3" />
                          )}
                          Generate
                        </button>
                      </div>
                    </div>
                    {customCodes.length > 0 && (
                      <div className="max-h-28 space-y-1.5 overflow-y-auto pr-1">
                        {customCodes.slice(0, 5).map((c) => (
                          <div
                            key={c.code}
                            className="flex items-center justify-between rounded-lg border border-[#1A315A] bg-[#081121] px-2.5 py-1.5 text-[11.5px]"
                          >
                            <span className="font-mono text-slate-100">{c.code}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-sky-300">+{c.credits}</span>
                              <button
                                type="button"
                                onClick={() => copyText(`gen-${c.code}`, c.code, `Copied ${c.code}.`)}
                                aria-label={`Copy ${c.code}`}
                                className="text-slate-400 hover:text-white cursor-pointer"
                              >
                                {copiedId === `gen-${c.code}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer Owner Sign-In */}
        <div className="flex items-center justify-between gap-3 border-t border-[#162848] bg-[#081121] px-6 py-3 text-[12px]">
          {isOwnerFree ? (
            <>
              <span className="truncate text-emerald-400">
                {signedInEmail
                  ? `Owner unlocked (${signedInEmail})`
                  : "Unlimited free AI unlocked"}
              </span>
              {signedInEmail ? (
                <button
                  type="button"
                  onClick={onOwnerSignOut}
                  className="shrink-0 text-slate-400 hover:text-white cursor-pointer"
                >
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOwnerSignIn}
                  className="shrink-0 font-medium text-sky-300 hover:text-white cursor-pointer"
                >
                  Owner sign-in
                </button>
              )}
            </>
          ) : (
            <>
              <span className="text-slate-400">
                {signedInEmail ? `Signed in: ${signedInEmail}` : "App owner? Drop Discord crates:"}
              </span>
              <button
                type="button"
                onClick={onOwnerSignIn}
                className="shrink-0 font-medium text-sky-300 hover:text-white cursor-pointer"
              >
                {signedInEmail ? "Switch Google account" : "Sign in with Google"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
