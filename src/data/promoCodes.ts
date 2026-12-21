import type { ReasoningLevel } from "../types.ts";

export interface PromoCodeDef {
  code: string;
  credits: number;
  label: string;
  unlimited?: boolean;
}

export const STARTER_CREDITS = 10;
export const MIN_CODE_CREDITS = 10;
export const MAX_CODE_CREDITS = 15;

export const OWNER_EMAIL = "emmanuelkibe77@gmail.com";

export function isOwnerEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === OWNER_EMAIL);
}

export const REASONING_CREDIT_COST: Record<ReasoningLevel, number> = {
  fast: 1,
  balanced: 2,
  deep: 4,
};

export function randomCodeCredits(min = MIN_CODE_CREDITS, max = MAX_CODE_CREDITS): number {
  const safeMin = Math.max(MIN_CODE_CREDITS, Math.min(MAX_CODE_CREDITS, Math.floor(min)));
  const safeMax = Math.max(safeMin, Math.min(MAX_CODE_CREDITS, Math.floor(max)));
  const span = safeMax - safeMin + 1;
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return safeMin + (arr[0] % span);
  }
  return safeMin + Math.floor(Math.random() * span);
}

// All promo codes are kept hidden from the public UI and grant 10-15 credits.
export const PROMO_CODES: PromoCodeDef[] = [
  { code: "SP-7K4N9M2Q", credits: 15, label: "Bonus Code" },
  { code: "SP-H3R8X5WT", credits: 10, label: "Bonus Code" },
  { code: "SP-C6P2V9JB", credits: 12, label: "Bonus Code" },
  { code: "SP-M4Z7D3NF", credits: 10, label: "Bonus Code" },
  { code: "SP-W8Y5L6KA", credits: 15, label: "Bonus Code" },
];

const LEGACY_PROMO_CODES: PromoCodeDef[] = [
  { code: "RELEASE", credits: 15, label: "Bonus Code" },
  { code: "UPDATE1", credits: 10, label: "Bonus Code" },
  { code: "UPDATE2", credits: 12, label: "Bonus Code" },
  { code: "UPDATE3", credits: 10, label: "Bonus Code" },
  { code: "UPDATE4", credits: 15, label: "Bonus Code" },
];

const SECRET_PROMO_CODES: PromoCodeDef[] = [
  { code: "SNOWUNLIMITED", credits: 0, label: "Unlimited AI Access", unlimited: true },
];

const SP_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRandomSpCode(): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let body = "";
  for (let i = 0; i < 8; i++) {
    body += SP_CHARSET[bytes[i] % SP_CHARSET.length];
  }
  return `SP-${body}`;
}

export function normalizePromoCode(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]+/g, "").trim();
}

export function findPromoCode(raw: string, customCodes: PromoCodeDef[] = []): PromoCodeDef | null {
  const normalized = normalizePromoCode(raw);
  if (!normalized) return null;
  const pools = [PROMO_CODES, customCodes, LEGACY_PROMO_CODES, SECRET_PROMO_CODES];
  for (const pool of pools) {
    const match = pool.find((p) => normalizePromoCode(p.code) === normalized);
    if (match) return match;
  }
  return null;
}
