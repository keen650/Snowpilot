import React, { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  LogOut,
  MessageSquarePlus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  clearGoogleAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from "../utils/googleDocsAuth.ts";
import {
  createGoogleDoc,
  getGoogleDoc,
  GoogleAuthExpiredError,
  listGoogleDocs,
  trashGoogleDoc,
  updateGoogleDocContent,
  type DriveDocSummary,
  type GoogleDocDetail,
} from "../utils/googleDocsApi.ts";

export interface DocDraftSeed {
  title: string;
  content: string;
}

interface GoogleDocsViewProps {
  draftSeed?: DocDraftSeed | null;
  onClearDraftSeed?: () => void;
  onSendDocToChat: (title: string, content: string) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  action: () => Promise<void>;
}

const GoogleSignInButton: React.FC<{ onClick: () => void; disabled?: boolean }> = ({
  onClick,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="inline-flex h-11 items-center justify-center gap-3 rounded-full border border-[#747775] bg-white px-5 text-[14px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F2F2F2] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
  >
    <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
    <span>{disabled ? "Connecting..." : "Sign in with Google"}</span>
  </button>
);

export const GoogleDocsView: React.FC<GoogleDocsViewProps> = ({
  draftSeed,
  onClearDraftSeed,
  onSendDocToChat,
  onNotify,
}) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const [docs, setDocs] = useState<DriveDocSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [selectedDoc, setSelectedDoc] = useState<GoogleDocDetail | null>(null);
  const [editorText, setEditorText] = useState("");
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocContent, setNewDocContent] = useState("");
  const [creatingDoc, setCreatingDoc] = useState(false);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [runningConfirm, setRunningConfirm] = useState(false);

  const handleAuthExpired = useCallback(() => {
    clearGoogleAccessToken();
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setAuthNotice("Your Google session expired. Sign in again to keep editing your documents.");
  }, []);

  const fetchDocs = useCallback(
    async (accessToken: string, query = "") => {
      setLoadingList(true);
      setListError(null);
      try {
        const files = await listGoogleDocs(accessToken, query);
        setDocs(files);
      } catch (err: any) {
        if (err instanceof GoogleAuthExpiredError) {
          handleAuthExpired();
          return;
        }
        setListError(String(err?.message || "Could not load your Google Docs."));
      } finally {
        setLoadingList(false);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!token || needsAuth) return;
    const timer = setTimeout(() => {
      fetchDocs(token, search);
    }, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [token, needsAuth, search, fetchDocs]);

  // Pre-open create modal when chat passes content to save as a Google Doc
  useEffect(() => {
    if (!draftSeed || needsAuth || !token) return;
    setNewDocTitle(draftSeed.title);
    setNewDocContent(draftSeed.content);
    setCreateOpen(true);
    onClearDraftSeed?.();
  }, [draftSeed, needsAuth, token, onClearDraftSeed]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setToken(result.accessToken);
      setNeedsAuth(false);
      onNotify("Connected to Google Docs.", "success");
    } catch (err: any) {
      setAuthNotice("Sign-in was cancelled or blocked. Allow pop-ups and try again.");
      if (err?.message && !String(err.message).includes("closed-by-user")) {
        onNotify("Could not complete Google sign-in.", "error");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await googleSignOut();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setDocs([]);
    setSelectedDoc(null);
    setEditorText("");
    onNotify("Signed out of Google Docs.", "info");
  };

  const openDocument = async (summary: DriveDocSummary) => {
    if (!token) return;
    setLoadingDoc(true);
    try {
      const detail = await getGoogleDoc(token, summary.id, summary.webViewLink);
      setSelectedDoc(detail);
      setEditorText(detail.text);
    } catch (err: any) {
      if (err instanceof GoogleAuthExpiredError) {
        handleAuthExpired();
        return;
      }
      onNotify(String(err?.message || "Could not open that document."), "error");
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleCreateDoc = async () => {
    if (!token) return;
    const title = newDocTitle.trim() || "Untitled SnowPilot Doc";
    setCreatingDoc(true);
    try {
      const created = await createGoogleDoc(token, title, newDocContent);
      setCreateOpen(false);
      setNewDocTitle("");
      setNewDocContent("");
      setSelectedDoc(created);
      setEditorText(created.text);
      fetchDocs(token, search);
      onNotify(`Created "${created.title}" in Google Docs.`, "success");
    } catch (err: any) {
      if (err instanceof GoogleAuthExpiredError) {
        handleAuthExpired();
        return;
      }
      onNotify(String(err?.message || "Could not create Google Doc."), "error");
    } finally {
      setCreatingDoc(false);
    }
  };

  const requestSaveUpdate = () => {
    if (!selectedDoc || !token) return;
    const targetDoc = selectedDoc;
    const nextText = editorText;
    setConfirmDialog({
      title: `Update "${targetDoc.title}"?`,
      description:
        "This will replace the current body text of this Google Doc with the text in the editor.",
      confirmLabel: "Save changes",
      action: async () => {
        setSavingDoc(true);
        try {
          const updated = await updateGoogleDocContent(
            token,
            targetDoc.documentId,
            nextText,
            targetDoc.endIndex
          );
          setSelectedDoc(updated);
          setEditorText(updated.text);
          fetchDocs(token, search);
          onNotify(`Saved changes to "${updated.title}".`, "success");
        } catch (err: any) {
          if (err instanceof GoogleAuthExpiredError) {
            handleAuthExpired();
            return;
          }
          onNotify(String(err?.message || "Could not update Google Doc."), "error");
        } finally {
          setSavingDoc(false);
        }
      },
    });
  };

  const requestTrashDoc = () => {
    if (!selectedDoc || !token) return;
    const targetDoc = selectedDoc;
    setConfirmDialog({
      title: `Move "${targetDoc.title}" to Trash?`,
      description:
        "This document will be moved to your Google Drive Trash. You can restore it later from Drive.",
      confirmLabel: "Move to Trash",
      destructive: true,
      action: async () => {
        try {
          await trashGoogleDoc(token, targetDoc.documentId);
          setSelectedDoc(null);
          setEditorText("");
          setDocs((prev) => prev.filter((d) => d.id !== targetDoc.documentId));
          onNotify(`Moved "${targetDoc.title}" to Trash.`, "info");
        } catch (err: any) {
          if (err instanceof GoogleAuthExpiredError) {
            handleAuthExpired();
            return;
          }
          onNotify(String(err?.message || "Could not move document to Trash."), "error");
        }
      },
    });
  };

  const formatDate = (iso?: string) => {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "";
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex h-full items-center justify-center bg-[#060D1A]">
        <div className="flex items-center gap-2.5 text-[14px] text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
          <span>Checking Google connection...</span>
        </div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <div className="flex h-full items-center justify-center overflow-y-auto bg-[#060D1A] px-6 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#192C4E] bg-[#0B162B] p-8 text-center sp-fade-up">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-500/35 bg-[#0F203D] text-sky-400">
            <FileText className="h-7 w-7" />
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-white">
            Connect Google Docs
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-slate-400">
            Sign in with Google to browse your Google Drive documents, read and edit Google Docs inside SnowPilot, save chat scripts directly to new docs, or send any doc into AI chat.
          </p>
          <p className="mt-2 text-[12px] text-slate-500">
            Accesses Google Docs and Google Drive only with your permission. Tokens stay in memory for this session only.
          </p>

          {authNotice && (
            <p className="mt-4 rounded-lg border border-amber-500/35 bg-amber-950/30 px-3 py-2 text-[12.5px] text-amber-200">
              {authNotice}
            </p>
          )}

          <div className="mt-6 flex justify-center">
            <GoogleSignInButton onClick={handleLogin} disabled={isLoggingIn} />
          </div>

          {draftSeed && (
            <p className="mt-4 text-[12px] text-sky-300">
              Sign in above to save &ldquo;{draftSeed.title}&rdquo; straight into a new Google Doc.
            </p>
          )}
        </div>
      </div>
    );
  }

  const isDirty = selectedDoc !== null && editorText !== selectedDoc.text;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#060D1A]">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#162848] bg-[#081121] px-5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
            <span>Google Docs</span>
            {user?.email && (
              <>
                <span className="font-normal text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="truncate text-[12.5px] font-normal text-slate-400">
                  {user.email}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewDocTitle("");
              setNewDocContent("");
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            New Doc
          </button>
          <button
            type="button"
            onClick={() => token && fetchDocs(token, search)}
            title="Refresh documents"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E355E] text-slate-300 hover:bg-[#12223E] hover:text-white cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E355E] px-3 py-1.5 text-[12.5px] font-medium text-slate-300 hover:bg-[#12223E] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Docs List */}
        <aside className="flex w-full max-w-[300px] shrink-0 flex-col border-r border-[#142542] bg-[#0A1426]">
          <div className="border-b border-[#142542] p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Google Docs..."
                className="w-full rounded-lg border border-[#1E355E] bg-[#081121] py-1.5 pl-8 pr-2.5 text-[12.5px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {loadingList ? (
              <div className="space-y-2 p-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-14 animate-pulse rounded-lg border border-[#162848] bg-[#0D1A33]"
                  />
                ))}
              </div>
            ) : listError ? (
              <div className="p-3 text-[12.5px] text-red-300">
                <p>{listError}</p>
                <button
                  type="button"
                  onClick={() => token && fetchDocs(token, search)}
                  className="mt-2.5 rounded-lg border border-red-500/35 px-3 py-1.5 text-[12px] font-medium text-red-200 hover:bg-red-500/15 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : docs.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <p className="text-[13px] font-medium text-slate-300">
                  {search.trim() ? "No matching documents" : "No Google Docs found"}
                </p>
                <p className="mt-1 text-[12px] text-slate-500">
                  {search.trim()
                    ? "Try a different search term."
                    : "Create a new document to save your Roblox & Blender notes or scripts."}
                </p>
                {!search.trim() && (
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="mt-4 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                  >
                    Create first doc
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                {docs.map((doc) => {
                  const active = selectedDoc?.documentId === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => openDocument(doc)}
                      className={`flex w-full flex-col rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? "bg-[#14284B] text-white"
                          : "text-slate-300 hover:bg-[#101F39] hover:text-white"
                      }`}
                    >
                      <span className="truncate text-[13px] font-medium">{doc.name}</span>
                      {doc.modifiedTime && (
                        <span className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatDate(doc.modifiedTime)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Document Editor */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#060D1A]">
          {loadingDoc ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-[13.5px] text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
              <span>Loading document...</span>
            </div>
          ) : !selectedDoc ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <FileText className="h-10 w-10 text-slate-600" />
              <h2 className="mt-4 text-[17px] font-semibold text-white">
                Select a Google Doc
              </h2>
              <p className="mt-1.5 max-w-sm text-[13.5px] text-slate-400">
                Choose any document on the left to read, edit, or send its contents into SnowPilot chat, or create a brand-new doc.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#162848] px-6 py-3.5">
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-[16px] font-semibold text-white">
                    {selectedDoc.title}
                  </h2>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">
                    {isDirty ? "Unsaved edits" : "Synced with Google Docs"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSendDocToChat(selectedDoc.title, editorText)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] bg-[#0D1A33] px-3 py-1.5 text-[12px] font-medium text-sky-300 hover:bg-[#132544] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    Send to Chat
                  </button>

                  {selectedDoc.webViewLink && (
                    <a
                      href={selectedDoc.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open in Docs
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={savingDoc || !isDirty}
                    onClick={requestSaveUpdate}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {savingDoc ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    Save changes
                  </button>

                  <button
                    type="button"
                    onClick={requestTrashDoc}
                    title="Move to Trash"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 px-2.5 py-1.5 text-[12px] font-medium text-red-300 hover:bg-red-500/15 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Trash
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-hidden p-5">
                <textarea
                  value={editorText}
                  onChange={(e) => setEditorText(e.target.value)}
                  placeholder="Write notes, Roblox Luau plans, or Blender scripts..."
                  className="h-full w-full resize-none rounded-xl border border-[#192C4E] bg-[#0B162B] p-5 font-mono text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create New Doc Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#223B68] bg-[#0B162B] p-6 shadow-2xl sp-fade-up">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-white">New Google Doc</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-[#132544] hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                  Document title
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="e.g. Roblox Sword System Notes"
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 text-[13.5px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                  Initial content (optional)
                </label>
                <textarea
                  rows={8}
                  value={newDocContent}
                  onChange={(e) => setNewDocContent(e.target.value)}
                  placeholder="Paste Luau code, Blender Python scripts, or game design notes..."
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 font-mono text-[12.5px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-[#234070] px-4 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingDoc}
                onClick={handleCreateDoc}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
              >
                {creatingDoc && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create Doc
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory User Confirmation Dialog for Updates / Deletions */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#223B68] bg-[#0B162B] p-6 shadow-2xl sp-fade-up">
            <h3 className="text-[16.5px] font-semibold text-white">{confirmDialog.title}</h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-400">
              {confirmDialog.description}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={runningConfirm}
                onClick={() => setConfirmDialog(null)}
                className="rounded-lg border border-[#234070] px-4 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={runningConfirm}
                onClick={async () => {
                  setRunningConfirm(true);
                  try {
                    await confirmDialog.action();
                  } finally {
                    setRunningConfirm(false);
                    setConfirmDialog(null);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-medium text-white disabled:opacity-60 cursor-pointer ${
                  confirmDialog.destructive
                    ? "bg-red-600 hover:bg-red-500"
                    : "bg-blue-600 hover:bg-blue-500"
                }`}
              >
                {runningConfirm && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
