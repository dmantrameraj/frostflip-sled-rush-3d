import type { SaveData } from '../types/game';

export const VIP_REWARD_COINS = 150;
export const VIP_REWARD_GEMS = 3;
const OVERRIDE_KEY = 'frostflip_lead_webhook_url';

export interface VipLeadInput {
  email: string;
  phone: string;
  consented: boolean;
  endpointUrl?: string;
}

export type VipLeadValidation =
  | { ok: true; email: string; phone: string }
  | { ok: false; reason: string };

export interface VipLeadResult {
  ok: boolean;
  syncedRemote: boolean;
  coinsAwarded: number;
  gemsAwarded: number;
  message: string;
}

/** Validate email format, mobile/WhatsApp digit count, and explicit opt-in consent. */
export function validateVipLead(
  rawEmail: string,
  rawPhone: string,
  consented: boolean,
): VipLeadValidation {
  const email = rawEmail.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(email)) {
    return { ok: false, reason: 'Please enter a valid email address.' };
  }

  const stripped = rawPhone.replace(/[^\d+]/g, '');
  const digitsOnly = stripped.replace(/\D/g, '');
  if (digitsOnly.length < 10 || digitsOnly.length > 15) {
    return {
      ok: false,
      reason: 'Enter a valid 10–15 digit WhatsApp / mobile number (with country code if needed).',
    };
  }

  const normalizedPhone = stripped.startsWith('+') ? `+${digitsOnly}` : digitsOnly;

  if (!consented) {
    return {
      ok: false,
      reason: 'Please tick the optional consent box to receive WhatsApp & email updates.',
    };
  }

  return { ok: true, email, phone: normalizedPhone };
}

/** Resolve configured HTTPS webhook URL (build env or QA override). */
export function getLeadWebhookUrl(): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const envUrl = metaEnv?.VITE_LEAD_WEBHOOK_URL;
  if (envUrl && envUrl.trim().startsWith('https://')) {
    return envUrl.trim();
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const override = window.localStorage.getItem(OVERRIDE_KEY);
      if (override && override.trim().startsWith('https://')) {
        return override.trim();
      }
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return '';
}

async function postLeadPayload(endpointUrl: string, payload: Record<string, unknown>): Promise<boolean> {
  if (!endpointUrl.startsWith('https://') || typeof fetch !== 'function') {
    return false;
  }
  try {
    // Use text/plain so Google Apps Script Web Apps do not fail CORS preflight OPTIONS in Android WebView
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Validate, grant one-time VIP coins/gems, and submit lead payload if an HTTPS webhook is configured. */
export async function submitVipLead(
  save: SaveData,
  input: VipLeadInput,
): Promise<VipLeadResult> {
  const check = validateVipLead(input.email, input.phone, input.consented);
  if (!check.ok) {
    return {
      ok: false,
      syncedRemote: false,
      coinsAwarded: 0,
      gemsAwarded: 0,
      message: check.reason,
    };
  }

  const nowIso = new Date().toISOString();
  const isFirstJoin = !save.vipJoined;
  const coinsAwarded = isFirstJoin ? VIP_REWARD_COINS : 0;
  const gemsAwarded = isFirstJoin ? VIP_REWARD_GEMS : 0;

  save.vipJoined = true;
  save.vipEmail = check.email;
  save.vipPhone = check.phone;
  save.vipConsentAt = nowIso;
  if (isFirstJoin) {
    save.coins += coinsAwarded;
    save.gems += gemsAwarded;
  }

  const endpoint = (input.endpointUrl ?? getLeadWebhookUrl()).trim();
  const syncedRemote = await postLeadPayload(endpoint, {
    email: check.email,
    phone: check.phone,
    consented: true,
    consentAt: nowIso,
    referralCode: save.referralCode,
    app: 'FrostFlip by MTS',
    platform: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
  });

  save.vipPendingSync = !syncedRemote;

  if (!endpoint.startsWith('https://')) {
    return {
      ok: true,
      syncedRemote: false,
      coinsAwarded,
      gemsAwarded,
      message: isFirstJoin
        ? `VIP Club joined! +${coinsAwarded} Coins & +${gemsAwarded} Gems (sync pending webhook setup).`
        : 'VIP preferences saved locally (sync pending webhook setup).',
    };
  }

  if (!syncedRemote) {
    return {
      ok: true,
      syncedRemote: false,
      coinsAwarded,
      gemsAwarded,
      message: isFirstJoin
        ? `Joined! +${coinsAwarded} Coins & +${gemsAwarded} Gems. Will sync automatically when online.`
        : 'Saved! Will sync automatically when online.',
    };
  }

  return {
    ok: true,
    syncedRemote: true,
    coinsAwarded,
    gemsAwarded,
    message: isFirstJoin
      ? `Welcome to VIP Frost Club! +${coinsAwarded} Coins & +${gemsAwarded} Gems added.`
      : 'VIP contact details updated!',
  };
}

/** Retry syncing any offline-captured VIP lead on startup when an HTTPS webhook is active. */
export async function syncPendingVipLead(save: SaveData): Promise<boolean> {
  if (!save.vipJoined || !save.vipPendingSync || !save.vipEmail || !save.vipPhone) {
    return false;
  }
  const endpoint = getLeadWebhookUrl();
  if (!endpoint) return false;
  const ok = await postLeadPayload(endpoint, {
    email: save.vipEmail,
    phone: save.vipPhone,
    consented: true,
    consentAt: save.vipConsentAt ?? new Date().toISOString(),
    referralCode: save.referralCode,
    app: 'FrostFlip by MTS',
    platform: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
  });
  if (ok) {
    save.vipPendingSync = false;
    return true;
  }
  return false;
}
