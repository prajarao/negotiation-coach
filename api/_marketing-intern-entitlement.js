/**
 * Full Offer in Hand (Pro) access plus BRIDGE Students tab for marketing interns — allowlisted
 * work emails only (no Stripe). UI treats `marketingInternPro` + `plan: pro` as Pro + BRIDGE;
 * API plan gate grants `student_paths` to all Pro users so BRIDGE endpoints work reliably.
 *
 * Env:
 *   MARKETING_INTERN_PRO_EMAILS — comma-separated emails (case-insensitive).
 *   The user’s **primary** Clerk email must match an entry.
 *
 * Clerk `publicMetadata.marketingInternPro` is set when Pro is granted here so we can
 * revoke safely if the primary email changes or is removed from the allowlist.
 * Does not override paid Pro from Stripe (`stripeSessionId` present, no intern flag).
 *
 * Requires CLERK_SECRET_KEY (same as other webhooks).
 */

import { clerkClient } from "@clerk/clerk-sdk-node";
import { supabase } from "./_supabase.js";

/** @returns {Set<string>} lowercased emails */
function parseMarketingInternEmails() {
  const raw = process.env.MARKETING_INTERN_PRO_EMAILS;
  if (!raw || typeof raw !== "string") return new Set();
  const emails = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return new Set(emails);
}

/**
 * @param {string|null|undefined} email
 * @returns {boolean}
 */
export function isMarketingInternEmail(email) {
  if (!email || typeof email !== "string") return false;
  return parseMarketingInternEmails().has(email.trim().toLowerCase());
}

/**
 * Paid Pro (Stripe) — do not tag or “refresh” as intern.
 * @param {Record<string, unknown>} prev
 * @returns {boolean}
 */
export function shouldSkipInternGrantBecausePaidPro(prev) {
  const p = prev || {};
  return (
    p.plan === "pro" &&
    Boolean(p.stripeSessionId) &&
    !p.marketingInternPro
  );
}

/**
 * @param {object} args
 * @param {string} args.clerkId
 * @param {string|null} [args.email] — stored on `users.email` when provided
 * @param {Record<string, unknown>} [args.existingPublicMetadata]
 * @returns {Promise<{ applied: boolean, skipped?: boolean }>}
 */
export async function applyMarketingInternPro({
  clerkId,
  email = null,
  existingPublicMetadata = {},
}) {
  if (!process.env.CLERK_SECRET_KEY) {
    console.error("[marketing-intern] CLERK_SECRET_KEY not set");
    return { applied: false };
  }

  const prev = existingPublicMetadata || {};

  try {
    await clerkClient.users.updateUserMetadata(clerkId, {
      publicMetadata: {
        ...prev,
        plan: "pro",
        planActivatedAt: new Date().toISOString(),
        planExpiresAt: null,
        expiresAt: null,
        marketingInternPro: true,
        sessionCount: prev.sessionCount ?? 0,
        emailCount: prev.emailCount ?? 0,
      },
    });
  } catch (e) {
    console.error("[marketing-intern] Clerk updateUserMetadata:", e?.message || e);
    return { applied: false };
  }

  try {
    const { data: existingRow } = await supabase
      .from("users")
      .select("usage_count, student_offer_compare_count, email")
      .eq("clerk_id", clerkId)
      .maybeSingle();

    const { error: sbError } = await supabase.from("users").upsert(
      {
        clerk_id: clerkId,
        ...(email ? { email } : {}),
        plan: "pro",
        usage_count: existingRow?.usage_count ?? 0,
        student_offer_compare_count:
          existingRow?.student_offer_compare_count ?? 0,
        plan_expires_at: null,
      },
      { onConflict: "clerk_id" }
    );
    if (sbError) {
      console.error("[marketing-intern] Supabase upsert:", sbError.message);
      return { applied: false };
    }
  } catch (e) {
    console.error("[marketing-intern] Supabase upsert:", e?.message || e);
    return { applied: false };
  }

  return { applied: true };
}

/**
 * @param {object} args
 * @param {string} args.clerkId
 * @param {string|null} [args.email] — stored on `users.email` when provided
 * @param {Record<string, unknown>} [args.existingPublicMetadata]
 * @returns {Promise<{ revoked: boolean }>}
 */
export async function revokeMarketingInternPro({
  clerkId,
  email = null,
  existingPublicMetadata = {},
}) {
  const prev = existingPublicMetadata || {};
  if (!prev.marketingInternPro) {
    return { revoked: false };
  }

  if (!process.env.CLERK_SECRET_KEY) {
    console.error("[marketing-intern] CLERK_SECRET_KEY not set — cannot revoke");
    return { revoked: false };
  }

  try {
    await clerkClient.users.updateUserMetadata(clerkId, {
      publicMetadata: {
        ...prev,
        plan: "free",
        planExpiresAt: null,
        expiresAt: null,
        marketingInternPro: false,
      },
    });
  } catch (e) {
    console.error("[marketing-intern] Clerk revoke updateUserMetadata:", e?.message || e);
    return { revoked: false };
  }

  try {
    const { data: existingRow } = await supabase
      .from("users")
      .select("usage_count, student_offer_compare_count, email")
      .eq("clerk_id", clerkId)
      .maybeSingle();

    const { error: sbError } = await supabase.from("users").upsert(
      {
        clerk_id: clerkId,
        ...(email ? { email } : {}),
        plan: "free",
        usage_count: existingRow?.usage_count ?? 0,
        student_offer_compare_count:
          existingRow?.student_offer_compare_count ?? 0,
        plan_expires_at: null,
      },
      { onConflict: "clerk_id" }
    );
    if (sbError) {
      console.error("[marketing-intern] Supabase revoke upsert:", sbError.message);
      return { revoked: false };
    }
  } catch (e) {
    console.error("[marketing-intern] Supabase revoke upsert:", e?.message || e);
    return { revoked: false };
  }

  return { revoked: true };
}
