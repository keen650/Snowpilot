import React, { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Gift,
  Loader2,
  LogOut,
  Mail,
  Rocket,
  User as UserIcon,
  X,
} from "lucide-react";
import type { CreditWallet } from "../types.ts";
import { isOwnerEmail } from "../data/promoCodes.ts";
import {
  emailSignIn,
  emailSignUp,
  googleSignOut,
  ownerGoogleSignIn,
  sendPasswordReset,
} from "../utils/googleDocsAuth.ts";

interface AuthModalProps {
  open: boolean;
  initialMode?: "login" | "signup";
  signedInEmail: string | null;
  signedInName: string | null;
  signedInPhoto: string | null;
  wallet: CreditWallet;
  hasUnlimited: boolean;
  onClose: () => void;
  onAuthChanged: (email: string | null, name: string | null, photo: string | null) => void;
  onOpenPromo: () => void;
  onOpenPushUpdate: () => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

function friendlyAuthError(err: unknown): string {
  const code = String((err as { code?: string })?.code || "");
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try logging in instead.";
    case "auth/weak-password":
      return "Password must be at least 6 characters long.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/operation-not-allowed":
      return "Email/password sign-in isn't enabled yet in Firebase Console. Use Continue with Google right now!";
    case "auth/popup-blocked":
      return "Pop-up was blocked by your browser. Allow pop-ups for this site and try again.";
    case "auth/popup-closed-by-user":
      return "";
    default:
      return String((err as Error)?.message || "Could not sign in right now. Please try again.");
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = "login",
  signedInEmail,
  signedInName,
  signedInPhoto,
  wallet,
  hasUnlimited,
  onClose,
  onAuthChanged,
  onOpenPromo,
  onOpenPushUpdate,
  onNotify,
}) => {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError(null);
      setInfo(null);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const isOwner = isOwnerEmail(signedInEmail);

  const handleGoogle = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const user = await ownerGoogleSignIn();
      onAuthChanged(user.email || null, user.displayName || null, user.photoURL || null);
      if (isOwnerEmail(user.email)) {
        onNotify("Welcome back, owner! Unlimited AI & Push Updates unlocked.", "success");
      } else {
        onNotify(`Signed in as ${user.displayName || user.email || "user"}.`, "success");
      }
      onClose();
    } catch (err) {
      const msg = friendlyAuthError(err);
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setInfo(null);

    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    try {
      const user =
        mode === "signup"
          ? await emailSignUp(email, password, name)
          : await emailSignIn(email, password);
      onAuthChanged(user.email || null, user.displayName || name.trim() || null, user.photoURL || null);
      setPassword("");
      onNotify(
        mode === "signup"
          ? `Account created! You have ${hasUnlimited ? "unlimited" : wallet.credits} credits ready.`
          : `Welcome back${user.displayName ? `, ${user.displayName}` : ""}!`,
        "success"
      );
      onClose();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError("Enter your email address above first, then click Forgot password.");
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setInfo("Password reset link sent! Check your inbox (and spam folder).");
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await googleSignOut();
      onAuthChanged(null, null, null);
      onNotify("Signed out.", "info");
      onClose();
    } catch {
      setError("Could not sign out right now.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={signedInEmail ? "Your Account" : "Sign In or Sign Up"}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#1E355E] bg-[#0B162B] p-6 shadow-2xl sp-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-blue-500/35 bg-[#0F203D]">
              <img
                src="/assets/snowpilot-icon.png"
                alt="SnowPilot"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h2 className="text-[17px] font-semibold text-white">
                {signedInEmail
                  ? "Your Account"
                  : mode === "signup"
                    ? "Create your SnowPilot account"
                    : "Log in to SnowPilot"}
              </h2>
              <p className="text-[12.5px] text-slate-400">
                {signedInEmail
                  ? isOwner
                    ? "Owner account · unlimited access"
                    : "Signed in to SnowPilot"
                  : "Access your workspace, credits & updates"}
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

        {signedInEmail ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3.5 rounded-xl border border-[#1A315A] bg-[#081121] p-4">
              {signedInPhoto ? (
                <img
                  src={signedInPhoto}
                  alt={signedInName || signedInEmail}
                  referrerPolicy="no-referrer"
                  className="h-11 w-11 shrink-0 rounded-full object-cover border border-blue-500/40"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600/25 text-[16px] font-semibold text-sky-300">
                  {(signedInName || signedInEmail).slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[14.5px] font-semibold text-white">
                    {signedInName || signedInEmail.split("@")[0]}
                  </span>
                  {isOwner && (
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-emerald-400">
                      Owner
                    </span>
                  )}
                </div>
                <div className="truncate text-[12px] text-slate-400">{signedInEmail}</div>
                <div className="mt-1 font-mono text-[11.5px] text-sky-300 tabular-nums">
                  {hasUnlimited
                    ? "∞ Unlimited AI credits"
                    : `${wallet.credits} credits left${wallet.deviceTag ? ` · ${wallet.deviceTag}` : ""}`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPromo();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#234070] bg-[#081121] px-3.5 py-2 text-[13px] font-medium text-slate-100 hover:bg-[#132544] cursor-pointer"
              >
                <Gift className="h-4 w-4 text-sky-400" />
                {isOwner ? "Crates & Codes" : "Redeem Code"}
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPushUpdate();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-[13px] font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                >
                  <Rocket className="h-4 w-4 text-sky-300" />
                  Push Update
                </button>
              )}
            </div>

            {error && <p className="text-[12px] text-red-300">{error}</p>}

            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/35 px-4 py-2 text-[13px] font-medium text-red-300 hover:bg-red-500/15 disabled:opacity-60 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        ) : (
          <>
            {/* Mode Switcher */}
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg border border-[#162848] bg-[#081121] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-md py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === "login"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-md py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  mode === "signup"
                    ? "bg-blue-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Sign Up
              </button>
            </div>

            {/* Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogle}
              disabled={busy}
              className="mt-4 inline-flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#243E6C] bg-[#081121] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:border-blue-500/50 hover:bg-[#10203C] disabled:opacity-60 cursor-pointer"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="my-4 flex items-center gap-3 text-[11.5px] text-slate-500">
              <div className="h-px flex-1 bg-[#162848]" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-[#162848]" />
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === "signup" && (
                <div>
                  <label className="mb-1 block text-[12px] text-slate-300">
                    Display name (optional)
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={60}
                      placeholder="Your name"
                      className="w-full rounded-lg border border-[#1E355E] bg-[#081121] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-[12px] text-slate-300">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#1E355E] bg-[#081121] py-2 pl-9 pr-3 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[12px] text-slate-300">Password</label>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11.5px] text-sky-400 hover:text-white cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
                    className="w-full rounded-lg border border-[#1E355E] bg-[#081121] py-2 pl-3 pr-10 text-[13px] text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && <p className="text-[12px] text-red-300">{error}</p>}
              {info && <p className="text-[12px] text-emerald-400">{info}</p>}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {mode === "signup" ? "Create Account" : "Log In"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
