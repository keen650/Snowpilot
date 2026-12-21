import React, { useEffect, useState } from "react";
import { Check, Copy, Loader2, Package, PackageOpen, Sparkles, X } from "lucide-react";
import type { CrateClaimResult, CrateSummary, CreditWallet } from "../types.ts";
import { getCurrentIdToken } from "../utils/googleDocsAuth.ts";
import { getHardwareIdHash } from "../utils/hardwareId.ts";
import { getOrCreateClaimerId } from "../utils/storage.ts";

interface CrateClaimModalProps {
  crateId: string | null;
  alreadyRedeemedCodes: string[];
  onClose: () => void;
  onRedeem: (code: string, credits: number) => void;
  onSyncWallet: (wallet: Partial<CreditWallet>) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

export const CrateClaimModal: React.FC<CrateClaimModalProps> = ({
  crateId,
  alreadyRedeemedCodes,
  onClose,
  onRedeem,
  onSyncWallet,
  onNotify,
}) => {
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [crate, setCrate] = useState<CrateSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<CrateClaimResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [redeemedLocal, setRedeemedLocal] = useState(false);

  useEffect(() => {
    if (!crateId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setClaimed(null);
    setRedeemedLocal(false);
    setCopied(false);

    const claimerId = getOrCreateClaimerId();
    getHardwareIdHash()
      .then((hwHash) =>
        fetch(`/api/crates/${encodeURIComponent(crateId)}?claimer=${encodeURIComponent(claimerId)}`, {
          headers: hwHash ? { "x-device-hash": hwHash } : {},
        })
      )
      .then(async (resp) => {
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error || "Could not load this crate.");
        return json.crate as CrateSummary;
      })
      .then((data) => {
        if (cancelled) return;
        setCrate(data);
        if (data.alreadyClaimed && data.yourCode && typeof data.yourCredits === "number") {
          setClaimed({
            ok: true,
            code: data.yourCode,
            credits: data.yourCredits,
            remaining: data.remaining,
            maxClaims: data.maxClaims,
            crateTitle: data.title,
            redeemed: Boolean(data.yourRedeemed),
          });
          setRedeemedLocal(
            Boolean(data.yourRedeemed) || alreadyRedeemedCodes.includes(data.yourCode)
          );
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError((err as Error)?.message || "Could not load this credit crate.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [crateId, alreadyRedeemedCodes]);

  if (!crateId) return null;

  const handleOpenCrate = async () => {
    if (!crate || claiming) return;
    setClaiming(true);
    setError(null);
    try {
      const claimerId = getOrCreateClaimerId();
      const hwHash = await getHardwareIdHash();
      const resp = await fetch(`/api/crates/${encodeURIComponent(crate.id)}/claim`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(hwHash ? { "x-device-hash": hwHash } : {}),
        },
        body: JSON.stringify({ claimerId }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || "Could not open this crate.");
      }
      const result: CrateClaimResult = {
        ok: true,
        code: String(json.code),
        credits: Number(json.credits),
        remaining: Number(json.remaining),
        maxClaims: Number(json.maxClaims),
        crateTitle: String(json.crateTitle || crate.title),
        redeemed: Boolean(json.redeemed),
      };
      setClaimed(result);
      setCrate((prev) =>
        prev
          ? {
              ...prev,
              remaining: result.remaining,
              claimedCount: Math.max(0, result.maxClaims - result.remaining),
              alreadyClaimed: true,
              yourCode: result.code,
              yourCredits: result.credits,
              yourRedeemed: result.redeemed,
            }
          : prev
      );
      setRedeemedLocal(result.redeemed || alreadyRedeemedCodes.includes(result.code));
      onNotify(`Crate opened! You unlocked ${result.code} (+${result.credits} credits).`, "success");
    } catch (err: unknown) {
      setError((err as Error)?.message || "Could not open this crate.");
    } finally {
      setClaiming(false);
    }
  };

  const handleCopy = async () => {
    if (!claimed) return;
    try {
      await navigator.clipboard.writeText(claimed.code);
      setCopied(true);
      onNotify(`Copied ${claimed.code}.`, "success");
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify("Could not copy automatically.", "error");
    }
  };

  const handleRedeemNow = async () => {
    if (!claimed || redeeming || redeemedLocal) return;
    setRedeeming(true);
    setError(null);
    try {
      const [hwHash, idToken] = await Promise.all([getHardwareIdHash(), getCurrentIdToken()]);
      const resp = await fetch("/api/promo/redeem", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(hwHash ? { "x-device-hash": hwHash } : {}),
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({ code: claimed.code }),
      });
      const json = await resp.json();
      if (json?.wallet) onSyncWallet(json.wallet);
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || "Could not redeem this code.");
      }
      const credits = Number(json.credits || claimed.credits);
      if (!json?.wallet) onRedeem(claimed.code, credits);
      setRedeemedLocal(true);
      onNotify(`Redeemed ${claimed.code}! +${credits} free AI credits added to your shared allowance.`, "success");
    } catch (err: unknown) {
      setError((err as Error)?.message || "Could not redeem this code.");
    } finally {
      setRedeeming(false);
    }
  };

  const isEmpty = Boolean(crate && (crate.closed || crate.remaining <= 0) && !claimed);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="SnowPilot Credit Crate"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#234070] bg-[#0B162B] p-6 shadow-2xl sp-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-400/30 bg-blue-600/20 text-sky-300">
              {claimed ? <PackageOpen className="h-5 w-5" /> : <Package className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-white">
                {crate?.title || "SnowPilot Credit Crate"}
              </h2>
              <p className="text-[12.5px] text-slate-400">
                Discord drop ·{" "}
                {crate
                  ? crate.minCredits === crate.maxCredits
                    ? `${crate.minCredits} free credits`
                    : `${crate.minCredits}–${crate.maxCredits} random credits`
                  : "10–15 random credits"}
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

        {loading ? (
          <div className="flex flex-col items-center justify-center py-10 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
            <p className="mt-3 text-[13px]">Checking crate availability...</p>
          </div>
        ) : claimed ? (
          <div className="mt-5">
            <div className="rounded-xl border border-emerald-500/30 bg-[#081526] p-5 text-center">
              <div className="text-[11.5px] font-medium text-emerald-400">
                Your randomized crate code
              </div>
              <div className="mt-2 font-mono text-[26px] font-bold tracking-wider text-white">
                {claimed.code}
              </div>
              <div className="mt-1.5 text-[13px] font-medium text-sky-300">
                Worth +{claimed.credits} free AI credits
              </div>
              <div className="mt-2 text-[11.5px] text-slate-400 tabular-nums">
                {claimed.remaining} of {claimed.maxClaims} crate claims remaining
              </div>
            </div>

            {error && <p className="mt-3 text-[12px] text-red-300">{error}</p>}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleRedeemNow}
                disabled={redeemedLocal || redeeming}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                  redeemedLocal
                    ? "border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 cursor-default"
                    : "bg-blue-600 text-white hover:bg-blue-500 cursor-pointer"
                }`}
              >
                {redeeming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : redeemedLocal ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {redeemedLocal ? "Added to your balance" : "Redeem Credits Now"}
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#234070] bg-[#081121] px-3.5 py-2.5 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="mt-3 text-center text-[11.5px] text-slate-500">
              Each crate code can only be redeemed once.
            </p>
          </div>
        ) : (
          <div className="mt-5">
            {crate && (
              <div className="rounded-xl border border-[#1A315A] bg-[#081121] p-5 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-500/35 bg-gradient-to-br from-blue-600/25 to-sky-500/10 text-sky-300">
                  <Package className="h-7 w-7" />
                </div>
                <div className="mt-3 text-[15px] font-semibold text-white">
                  {isEmpty ? "Crate is empty" : "Ready to open"}
                </div>
                <div className="mt-1 text-[12.5px] text-slate-400 tabular-nums">
                  {crate.closed
                    ? "This drop was closed by the owner."
                    : isEmpty
                      ? `All ${crate.maxClaims} codes have been claimed.`
                      : `${crate.remaining} of ${crate.maxClaims} claims left · one code per person`}
                </div>
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#0E1C36]">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isEmpty ? "bg-slate-600" : "bg-sky-400"
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, Math.round((crate.remaining / Math.max(1, crate.maxClaims)) * 100))
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {error && <p className="mt-3 text-center text-[12.5px] text-red-300">{error}</p>}

            <button
              type="button"
              onClick={handleOpenCrate}
              disabled={claiming || isEmpty || !crate}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:bg-[#172B4D] disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
            >
              {claiming ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PackageOpen className="h-4 w-4" />
              )}
              {isEmpty ? "No claims remaining" : "Open Crate & Reveal Code"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
