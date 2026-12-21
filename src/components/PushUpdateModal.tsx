import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, RefreshCw, Rocket, Trash2, X } from "lucide-react";
import type { AppUpdateNotice } from "../types.ts";
import { getCurrentIdToken } from "../utils/googleDocsAuth.ts";

interface PushUpdateModalProps {
  open: boolean;
  isSignedInOwner: boolean;
  onOwnerSignIn: () => void;
  onClose: () => void;
  onPushed: (update: AppUpdateNotice) => void;
  onDeleted: (updateId: string) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

function getShareOrigin(): string {
  if (typeof window === "undefined") return "";
  const origin = window.location.origin;
  return origin.includes("://ais-dev-") ? origin.replace("://ais-dev-", "://ais-pre-") : origin;
}

export const PushUpdateModal: React.FC<PushUpdateModalProps> = ({
  open,
  isSignedInOwner,
  onOwnerSignIn,
  onClose,
  onPushed,
  onDeleted,
  onNotify,
}) => {
  const [version, setVersion] = useState("v4.3.0");
  const [title, setTitle] = useState("New SnowPilot Update");
  const [notes, setNotes] = useState("");
  const [forceRefresh, setForceRefresh] = useState(true);
  const [pushRobloxPlugin, setPushRobloxPlugin] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AppUpdateNotice[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const resp = await fetch("/api/updates");
      if (!resp.ok) return;
      const json = await resp.json();
      setHistory(Array.isArray(json?.history) ? json.history : []);
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setError(null);
      loadHistory();
    }
  }, [open, loadHistory]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedInOwner || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error("Sign in with the owner Google account first.");
      const resp = await fetch("/api/updates", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          version: version.trim() || "v4.3.0",
          title: title.trim() || "New Update Available",
          notes: notes.trim(),
          forceRefresh,
          pushRobloxPlugin,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.update) {
        throw new Error(json?.error || "Could not push update.");
      }
      const created = json.update as AppUpdateNotice;
      setHistory((prev) => [created, ...prev]);
      setNotes("");
      onPushed(created);
      onNotify(
        pushRobloxPlugin
          ? `Pushed ${created.version} to all users${json.robloxConnected ? " and Roblox Studio!" : " (Roblox update check queued)."}`
          : `Pushed ${created.version} live to all users!`,
        "success"
      );
    } catch (err: unknown) {
      setError((err as Error)?.message || "Could not push update.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const token = await getCurrentIdToken();
      if (!token) throw new Error("Sign in with Google first.");
      const resp = await fetch(`/api/updates/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const json = await resp.json().catch(() => ({}));
        throw new Error(json?.error || "Could not delete update.");
      }
      setHistory((prev) => prev.filter((u) => u.id !== id));
      onDeleted(id);
      onNotify("Update notice removed.", "info");
    } catch (err: unknown) {
      onNotify((err as Error)?.message || "Could not remove update.", "error");
    }
  };

  const handleCopyDiscord = async (u: AppUpdateNotice) => {
    const text = [
      `**SnowPilot Update ${u.version} — ${u.title}**`,
      u.notes || "Refresh the app to grab the latest update!",
      getShareOrigin(),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(u.id);
      onNotify("Copied Discord update post!", "success");
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      onNotify("Could not copy automatically.", "error");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Push App Update"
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
              <Rocket className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-white">Push Update</h2>
              <p className="text-[12.5px] text-slate-400">
                Broadcast a live update banner &amp; trigger Roblox plugin checks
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

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!isSignedInOwner ? (
            <div className="rounded-xl border border-[#1E355E] bg-[#081121] p-5 text-center">
              <Rocket className="mx-auto h-7 w-7 text-sky-400" />
              <h3 className="mt-2.5 text-[15px] font-semibold text-white">
                Owner sign-in required
              </h3>
              <p className="mt-1 text-[12.5px] text-slate-400">
                Sign in with your owner Google account to push live updates to users.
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
              <form
                onSubmit={handleSubmit}
                className="rounded-xl border border-[#1A315A] bg-[#081121] p-4 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11.5px] text-slate-400">Version</label>
                    <input
                      type="text"
                      value={version}
                      onChange={(e) => setVersion(e.target.value)}
                      maxLength={24}
                      placeholder="v4.3.0"
                      className="w-full rounded-lg border border-[#1E355E] bg-[#0B162B] px-3 py-1.5 font-mono text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11.5px] text-slate-400">Update title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={80}
                      placeholder="New features & fixes"
                      className="w-full rounded-lg border border-[#1E355E] bg-[#0B162B] px-3 py-1.5 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11.5px] text-slate-400">
                    What&apos;s new (shown in the banner)
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={400}
                    placeholder="e.g. New Roblox showcase images, Discord credit crates, and faster Studio sync..."
                    className="w-full resize-none rounded-lg border border-[#1E355E] bg-[#0B162B] px-3 py-2 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-2 pt-1 text-[12.5px] text-slate-300">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={forceRefresh}
                      onChange={(e) => setForceRefresh(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                    <span>Show a Refresh button on users&apos; update banner</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={pushRobloxPlugin}
                      onChange={(e) => setPushRobloxPlugin(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                    <span>Push live update check to connected Roblox Studio plugins</span>
                  </label>
                </div>

                {error && <p className="text-[12px] text-red-300">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Rocket className="h-4 w-4" />
                  )}
                  Push Update Now
                </button>
              </form>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[12px] font-medium text-slate-300">
                    Pushed updates ({history.length})
                  </span>
                  <button
                    type="button"
                    onClick={loadHistory}
                    className="inline-flex items-center gap-1 text-[11.5px] text-sky-400 hover:text-white cursor-pointer"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingHistory ? "animate-spin" : ""}`} />
                    Refresh
                  </button>
                </div>

                {history.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#1E355E] py-6 text-center text-[12.5px] text-slate-500">
                    No updates pushed yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {history.map((u) => (
                      <div
                        key={u.id}
                        className="rounded-xl border border-[#1A315A] bg-[#081121] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[12px] font-semibold text-sky-400">
                                {u.version}
                              </span>
                              <span className="truncate text-[13.5px] font-semibold text-white">
                                {u.title}
                              </span>
                            </div>
                            {u.notes && (
                              <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
                                {u.notes}
                              </p>
                            )}
                            <div className="mt-1.5 text-[11px] text-slate-500">
                              {new Date(u.createdAt).toLocaleString()}
                              {u.robloxPluginPushed ? " · Studio plugin notified" : ""}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyDiscord(u)}
                              title="Copy Discord post"
                              className="rounded p-1.5 text-slate-400 hover:bg-[#132544] hover:text-white cursor-pointer"
                            >
                              {copiedId === u.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(u.id)}
                              title="Remove update notice"
                              className="rounded p-1.5 text-slate-500 hover:bg-[#132544] hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
