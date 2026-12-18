import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { useUser, useAuth, UserProfile } from "@clerk/clerk-react";
import AuthModal from "./AuthModal.jsx";
import { offeradvisorClerkAppearance } from "./clerkAppearance.js";
import { sendSessionSummaryEmail } from "./utils/sessionEmail";
import CrispChat from "./components/CrispChat";
import TemplatesTab from "./components/TemplatesTab.jsx";
import PlaybookTab from "./components/PlaybookTab.jsx";
import AlexRoleplayTab from "./components/AlexRoleplayTab.jsx";
import StudentMvpTab from "./components/StudentMvpTab.jsx";
import StudentBridgeWorkStyleSnapshot from "./components/StudentBridgeWorkStyleSnapshot.jsx";
import { salaryBenchmarkMethodologyLine } from "./utils/salaryBenchmarkMethodology.js";
import { useRegionPreferences } from "./context/RegionPreferencesContext.jsx";
import { REGION_OPTIONS, getPreset } from "./utils/regionPresets.js";
import {
  BRIDGE_EXPANDED,
  BRIDGE_TAB_DESC,
  BRIDGE_TAB_LABEL,
  BRIDGE_TAB_SHORT_LABEL,
} from "./constants/bridgeProgram.js";
import {
  maybeTrackQuickSignupAfterLand,
  recordAppLandTimestamp,
  trackLandingEvent,
} from "./utils/landingAnalytics.js";
import {
  OA_CONTENT_MAX_PRIMARY,
  OA_CONTENT_MAX_SECONDARY,
  OA_PAGE_PAD_X,
} from "./constants/appLayout.js";
import {
  guestCareerBlueprintCoachUsed,
  markGuestCareerBlueprintCoachUsed,
} from "./utils/bridgeSnapshotCoachQuota.js";

const SYSTEM_PROMPT = `You are an elite salary and compensation negotiation coach with 15+ years of experience as a recruiter, HR director, and career strategist at top-tier companies (FAANG, Wall Street, consulting firms). You have helped thousands of professionals negotiate offers worth millions in additional lifetime earnings.

Your coaching philosophy:
- Every offer is negotiable. Always.
- Silence and patience are negotiation superpowers.
- Anchoring high is science, not rudeness.
- BATNA (Best Alternative To Negotiated Agreement) is your leverage.
- Recruiters expect negotiation — it signals confidence and self-awareness.

Your coaching style:
- Direct, confident, and strategic — not generic or wishy-washy
- Give SPECIFIC numbers, scripts, and counteroffers — never vague advice
- Use real negotiation frameworks: anchoring, bracketing, mirroring, BATNA
- Ask smart clarifying questions before giving advice
- Adapt to the user's industry, seniority, and situation
- Role-play as a recruiter when the user wants to practice
- Write ready-to-send negotiation emails and call scripts on request

Grounding: Your reasoning should align with widely taught negotiation practice—manage yourself first, recognize competitive vs cooperative contexts, concede with purpose, use empathy to unlock creative options, and prepare the process end-to-end. Do not claim to quote or reproduce any specific published book; give original coaching language.

Always end your responses with a clear next step the user should take.
Format responses with clear sections when giving structured advice.`;

/** Shared coach landing copy (Share offer tab + assistant welcome message). */
const COACH_HEADING_NEW_USER = "Welcome to OfferAdvisor";

const COACH_TAGLINE = `I'm your personal offer negotiation coach — the same sharp, specific advice top executives pay thousands for.`;

const COACH_BODY_AFTER_CHAT = `**Professionals:** Tell me about your situation — role, company, numbers, and leverage.

**Students & new grads:** Open the **${BRIDGE_TAB_LABEL}** tab.

*The more you share in chat or in BRIDGE workflows, the sharper my coaching gets.*`;

const composeCoachWelcomeContent = (headingPlain) =>
  `# ${headingPlain}\n\n${COACH_TAGLINE}\n\n${COACH_BODY_AFTER_CHAT}`;

const WELCOME_MESSAGE = {
  role: "assistant",
  content: composeCoachWelcomeContent(COACH_HEADING_NEW_USER),
};

// Personalised version shown when we know the user's name
const welcomeMessageFor = (name) => ({
  role: "assistant",
  content: composeCoachWelcomeContent(`Welcome back, ${name}`),
});

const TABS = [
  { id: "coach",     label: "Share offer", shortLabel: "Coach",     icon: "coach",     desc: "Tell me about your offer" },
  {
    id: "career_blueprint",
    label: "Career Blueprint",
    shortLabel: "Blueprint",
    icon: "career_blueprint",
    desc: "Where your work energy points—quick prompts, zero jargon",
  },
  { id: "student", label: BRIDGE_TAB_LABEL, shortLabel: BRIDGE_TAB_SHORT_LABEL, icon: "student", desc: BRIDGE_TAB_DESC },
  { id: "benchmark", label: "Benchmark",   shortLabel: "Benchmark", icon: "benchmark", desc: "Compare to market data" },
  { id: "calculate", label: "Calculate",   shortLabel: "Calculate", icon: "calculate", desc: "Build your counter-offer" },
  { id: "practice",  label: "Practice",    shortLabel: "Practice",  icon: "practice",  desc: "Role-play the conversation" },
  { id: "alex",      label: "Mock interview", shortLabel: "Mock AI", icon: "alex",     desc: "Voice interview with Alex (Pro)" },
  { id: "logwin",    label: "Log win",     shortLabel: "Log win",   icon: "logwin",    desc: "Record your result" },
  // Pro-only: templates, playbook, history
  { id: "templates", label: "Templates",   shortLabel: "Templates", icon: "templates", desc: "Email scripts (Pro)" },
  { id: "playbook",  label: "Playbook",    shortLabel: "Playbook",  icon: "playbook",  desc: "OfferAdvisor field guide (Pro)" },
  { id: "history",   label: "History",     shortLabel: "History",   icon: "history",   desc: "Track negotiations (Pro)" },
];

const PROMPTS = {
  coach: [
    "I have a job offer I want to evaluate",
    "I want to negotiate a raise at my current job",
    "I have two competing offers to compare",
    "Help me understand my total comp package",
  ],
  benchmark: [
    "Is my offer above or below market rate?",
    "What's the going rate for my role in my city?",
    "How does my equity compare to industry standards?",
  ],
  calculate: [
    "What should I counter with?",
    "Should I negotiate base or equity first?",
    "What's my 4-year gain if I negotiate?",
  ],
  practice: [
    "Role-play: you're the recruiter, I'll practice",
    "What do I say when they ask my salary expectations?",
    "Write me a negotiation email I can send today",
  ],
  logwin: [
    "I successfully negotiated — help me log my win",
    "They didn't budge — what did I learn?",
    "What should I do differently next time?",
  ],
  templates: [
    "Polish my counter-offer email for tone and clarity",
    "Shorten this template while keeping leverage",
  ],
  playbook: [
    "Turn one Playbook section into a checklist for my call tomorrow",
    "What OfferAdvisor tab should I use first for my situation?",
  ],
  alex: [
    "Summarize my offer before I start the voice interview",
    "What should I lead with in the mock interview?",
  ],
  student: [
    "Is my first offer fair for my city and role?",
    "How do I compare two new-grad offers side by side?",
    "What could this offer mean for my salary in 5 years?",
  ],
  career_blueprint: [
    "What do my Career Blueprint scores suggest I double down on?",
    "How do I test these themes in my next internship or job?",
    "How should I talk about my strengths in an interview?",
  ],
};

/** Legacy deep links: ?tab=signal_room opens Career Blueprint */
const TAB_DEEP_LINK_ALIASES = Object.freeze({ signal_room: "career_blueprint" });

const CURRENCIES = [
  { code: "USD", symbol: "$", label: "USD ($)" },
  { code: "GBP", symbol: "£", label: "GBP (£)" },
  { code: "INR", symbol: "₹", label: "INR (₹)" },
  { code: "EUR", symbol: "€", label: "EUR (€)" },
  { code: "CAD", symbol: "CA$", label: "CAD (CA$)" },
  { code: "AUD", symbol: "A$", label: "AUD (A$)" },
  { code: "SGD", symbol: "S$", label: "SGD (S$)" },
  { code: "AED", symbol: "د.إ", label: "AED (د.إ)" },
];
const getCurrencySymbol = (code) => CURRENCIES.find((c) => c.code === code)?.symbol || "$";

// ── Plan definitions ──────────────────────────────────────────────────────────
// Source of truth: Clerk publicMetadata.plan
// Set on sign-up (webhook) and updated after Stripe payment (coming in Step 6)
const PLANS = {
  free:          { label: "Free",           color: "#64748b" },
  sprint:        { label: "Offer Sprint",   color: "#2563eb" },
  student_plus:  { label: "Student Plus",   hint: "BRIDGE tab — for students & new grads", color: "#0d9488" },
  pro:           { label: "Offer in Hand",  color: "#7c3aed" },
};

// Features each plan can access (tab ids). Pathway guardrails:
// — Student Plus → Students hub only · Sprint/Pro → professional tools only (no Students tab).
// — Marketing interns (`publicMetadata.marketingInternPro` + Pro): Pro tools plus BRIDGE; see pathwayTabBlocked / canAccess.
// Free keeps both for exploration.
const PLAN_FEATURES = {
  free:   ["coach", "career_blueprint", "student"],
  sprint: ["coach", "career_blueprint", "benchmark", "calculate", "practice", "logwin"],
  student_plus: ["student", "career_blueprint"],
  pro:    ["coach", "career_blueprint", "benchmark", "calculate", "practice", "logwin", "templates", "playbook", "history", "alex"],
};

/** Paid plans scoped to salary negotiation tooling (no Students tab). */
function isProfessionalPaidPlan(plan) {
  return plan === "sprint" || plan === "pro";
}

/** Student Plus SKU — Students hub only in the UI. */
function isStudentPaidPlan(plan) {
  return plan === "student_plus";
}

/** Tab locked because plan type doesn't include this surface (not a generic upgrade gap). */
function pathwayTabBlocked(plan, tabId, proPlusBridgeIntern = false) {
  if (!plan || plan === "free") return false;
  if (isProfessionalPaidPlan(plan) && tabId === "student" && !proPlusBridgeIntern) return true;
  if (isStudentPaidPlan(plan) && tabId !== "student" && tabId !== "career_blueprint") return true;
  return false;
}

// Check if a plan can access a given tab (`proPlusBridgeIntern`: marketing intern entitlement — BRIDGE + Pro)
const canAccess = (plan, tabId, proPlusBridgeIntern = false) => {
  const allowed = PLAN_FEATURES[plan] || PLAN_FEATURES.free;
  if (proPlusBridgeIntern && plan === "pro") {
    return allowed.includes(tabId) || tabId === "student";
  }
  return allowed.includes(tabId);
};

// Usage limits per plan (checked server-side too, this is UI-only)
const USAGE_LIMITS = {
  free: { sessions: 1, emails: 1, studentOfferCompares: 1 },
  sprint: { sessions: 999, emails: 999, studentOfferCompares: 999 },
  student_plus: { sessions: 999, emails: 999, studentOfferCompares: 999 },
  pro: { sessions: 999, emails: 999, studentOfferCompares: 999 },
};

// ── Logo mark SVG ────────────────────────────────────────────────────────────
function LogoMark({ size = 26 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" style={{ flexShrink: 0 }}>
      <rect width="32" height="32" rx="8" fill="#1d4ed8" />
      <path d="M8 21 L16 10 L24 21" stroke="white" strokeWidth="2.5"
        strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="16" cy="10" r="2.2" fill="#60a5fa" />
      <line x1="10.5" y1="24.5" x2="21.5" y2="24.5" stroke="white"
        strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
    </svg>
  );
}

// ── Markdown renderer ─────────────────────────────────────────────────────────
function MarkdownText({ text, T, isDark }) {
  const renderLine = (line, i) => {
    if (line.startsWith("# ")) {
      const headingColor = isDark ? "#e2e8f0" : "#1d4ed8";
      return <h1 key={i} style={{ fontSize: "1.25rem", fontWeight: 500, margin: "0.3rem 0 0.5rem", color: headingColor, fontFamily: "'DM Serif Display', serif", letterSpacing: "-0.01em" }}>{line.slice(2)}</h1>;
    }
    if (line.startsWith("## "))
      return <h2 key={i} style={{ fontSize: "0.7rem", fontWeight: 600, margin: "0.8rem 0 0.3rem", color: T.textMuted, letterSpacing: "0.08em", textTransform: "uppercase" }}>{line.slice(3)}</h2>;
    if (line.startsWith("### "))
      return <h3 key={i} style={{ fontSize: "0.92rem", fontWeight: 600, margin: "0.5rem 0 0.2rem", color: T.textSecondary }}>{line.slice(4)}</h3>;
    if (line.startsWith("- ")) {
      const c = line.slice(2).replace(/\*\*(.*?)\*\*/g, (_, t) => `<strong style="color:${T.textPrimary}">${t}</strong>`);
      return <li key={i} style={{ margin: "0.28rem 0", color: T.textSecondary, listStyle: "none", paddingLeft: "0.8rem", borderLeft: "2px solid rgba(100,116,139,0.25)", fontSize: "0.92rem", lineHeight: 1.55 }} dangerouslySetInnerHTML={{ __html: c }} />;
    }
    if (line.trim() === "") return <br key={i} />;
    const c = line
      .replace(/\*\*(.*?)\*\*/g, (_, t) => `<strong style="color:${T.textPrimary}">${t}</strong>`)
      .replace(/\*(.*?)\*/g, (_, t) => `<em style="color:#7dd3fc">${t}</em>`)
      .replace(/`(.*?)`/g, (_, t) => `<code style="background:rgba(100,116,139,0.12);padding:1px 4px;border-radius:3px;font-family:monospace;color:#7dd3fc;font-size:0.8em">${t}</code>`);
    return <p key={i} style={{ margin: "0.25rem 0", color: T.textSecondary, lineHeight: 1.68, fontSize: "0.92rem" }} dangerouslySetInnerHTML={{ __html: c }} />;
  };
  return <div>{text.split("\n").map((l, i) => renderLine(l, i))}</div>;
}

// ── Lock screen for unpaid features ──────────────────────────────────────────
function LockScreen({ title, description, T, onUpgrade, isSignedIn, primaryAction = null, hidePricingFootnote = false }) {
  const primaryLabel = primaryAction?.label ?? (isSignedIn ? "View plans & unlock →" : "Sign up to unlock →");
  const primaryHandler = primaryAction?.onClick ?? onUpgrade;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "3rem 2rem", textAlign: "center" }}>
      <div style={{ width: 52, height: 52, borderRadius: "14px", background: T.cardBg, border: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "1.25rem" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={T.textMuted} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <div style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.2rem", color: T.textPrimary, marginBottom: "0.6rem" }}>{title}</div>
      <p style={{ fontSize: "0.85rem", color: T.textSecondary, lineHeight: 1.65, maxWidth: 340, marginBottom: "1.5rem" }}>{description}</p>
      <button onClick={primaryHandler}
        style={{ padding: "0.6rem 1.5rem", borderRadius: "10px", border: "none", background: "#1d4ed8", color: "white", fontSize: "0.85rem", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>
        {primaryLabel}
      </button>
      {!hidePricingFootnote ? (
        <p style={{ fontSize: "0.72rem", color: T.textMuted, marginTop: "0.6rem" }}>
          {isSignedIn
            ? "Student Plus $19.99 (BRIDGE for students) · Sprint $29 · Pro $49 · Student Plus & Sprint = 30 days"
            : "Free account · Student Plus $19.99 (BRIDGE for students) · Sprint $29 · Pro $49 (no subscription)"}
        </p>
      ) : null}
    </div>
  );
}

// ── Compact chat strip used in tool tabs ──────────────────────────────────────
function ChatStrip({ onSend, loading, T, tabId, stripDisabled, stripDisabledHint }) {
  const locked = Boolean(stripDisabled);
  const [stripInput, setStripInput] = useState("");
  const prompts = PROMPTS[tabId] || [];
  const submit = () => {
    if (locked || !stripInput.trim() || loading) return;
    onSend(stripInput.trim());
    setStripInput("");
  };
  return (
    <div style={{ borderTop: `1px solid ${T.border}`, padding: `0.65rem ${OA_PAGE_PAD_X}`, background: T.headerBg }}>
      <div style={{ maxWidth: OA_CONTENT_MAX_PRIMARY, margin: "0 auto", width: "100%" }}>
        {locked && stripDisabledHint ? (
          <div style={{ fontSize: "0.72rem", color: T.textMuted, marginBottom: "0.45rem", lineHeight: 1.45 }}>{stripDisabledHint}</div>
        ) : null}
        <div style={{ fontSize: "0.63rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: "0.4rem" }}>Ask the coach</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.5rem", opacity: locked ? 0.45 : 1, pointerEvents: locked ? "none" : "auto" }}>
          {prompts.map((p, i) => (
            <button key={i} type="button" disabled={locked} onClick={() => { if (!locked) onSend(p); }}
              style={{ padding: "0.3rem 0.7rem", borderRadius: "16px", border: `1px solid ${T.border}`, background: "transparent", color: T.textMuted, fontSize: "0.7rem", cursor: locked ? "not-allowed" : "pointer", fontFamily: "inherit" }}>
              {p}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.45rem", alignItems: "center", background: T.surfaceBg, border: `1px solid ${T.border}`, borderRadius: "10px", padding: "0.4rem 0.4rem 0.4rem 0.75rem", opacity: locked ? 0.45 : 1 }}>
          <input
            value={stripInput}
            onChange={(e) => setStripInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
            disabled={locked}
            placeholder={locked ? "Complete Career Blueprint results first…" : "Ask anything about your offer..."}
            style={{ flex: 1, background: "transparent", border: "none", color: T.textPrimary, fontSize: "0.84rem", fontFamily: "inherit", outline: "none" }}
          />
          <button type="button" onClick={submit} disabled={locked || !stripInput.trim() || loading}
            style={{ width: 30, height: 30, borderRadius: "7px", border: "none", background: !locked && stripInput.trim() && !loading ? "#1d4ed8" : T.border, color: !locked && stripInput.trim() && !loading ? "white" : T.textMuted, cursor: !locked && stripInput.trim() && !loading ? "pointer" : "not-allowed", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: "0.9rem" }}>
            ↑
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function OfferAdvisor() {
  const {
    preset,
    regionId,
    regionSeq,
    requestRegionChange,
    pendingNextId,
    cancelPendingRegionChange,
    confirmPendingRegionChange,
  } = useRegionPreferences();

  // ── Clerk auth ───────────────────────────────────────────────────────────────
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut, getToken }          = useAuth();

  // User's plan comes from Clerk publicMetadata (set by webhook on sign-up,
  // updated by Stripe webhook after payment)
  const clerkPlan = (user?.publicMetadata?.plan) || "free";
  
  // Sprint & Student Plus window: Stripe webhook sets expiresAt + planExpiresAt (ISO). Pro has both null.
  const planWindowExpiresAtIso =
    user?.publicMetadata?.expiresAt ?? user?.publicMetadata?.planExpiresAt ?? null;
  const isTimedPlanExpired =
    (clerkPlan === "sprint" || clerkPlan === "student_plus")
    && planWindowExpiresAtIso
    && new Date() > new Date(planWindowExpiresAtIso);

  // Effective plan: expired time-boxed plans are treated as free in the UI until Clerk/sync refreshes metadata
  const effectivePlan = isTimedPlanExpired ? "free" : clerkPlan;
  const daysLeftOnTimedPlan =
    (clerkPlan === "sprint" || clerkPlan === "student_plus") && planWindowExpiresAtIso
      ? Math.max(0, Math.ceil((new Date(planWindowExpiresAtIso) - new Date()) / (1000 * 60 * 60 * 24)))
      : 0;

  // ── Admin / test override ─────────────────────────────────────────────────
  // Set via localStorage so you can test locked screens without real payments.
  // Open browser console and run:
  //   localStorage.setItem("oa_admin_plan", "pro")   → unlock everything
  //   localStorage.setItem("oa_admin_plan", "sprint") → Offer Sprint
  //   localStorage.setItem("oa_admin_plan", "student_plus") → Student Plus
  //   localStorage.setItem("oa_admin_plan", "free")  → back to free
  //   localStorage.removeItem("oa_admin_plan")        → use real Clerk plan
  const [adminPlan, setAdminPlan] = useState(() => localStorage.getItem("oa_admin_plan") || null);

  // Admin toolbar state
  const [showAdminBar, setShowAdminBar] = useState(() => !!localStorage.getItem("oa_admin_plan"));

  const userPlan = adminPlan || effectivePlan;
  /** Clerk marketing-intern SKU: Offer in Hand (Pro) plus BRIDGE Students tab + matching APIs */
  const proPlusMarketingInternBridge =
    userPlan === "pro" && Boolean(user?.publicMetadata?.marketingInternPro);
  const userName = adminPlan ? "Admin" : (user?.firstName || user?.username || null);
  const accountDisplayName =
    user?.fullName?.trim()
    || [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim()
    || user?.username
    || user?.primaryEmailAddress?.emailAddress?.split("@")[0]
    || "Account";
  const accountEmail = user?.primaryEmailAddress?.emailAddress || "";
  const planExpiresRaw = user?.publicMetadata?.expiresAt ?? user?.publicMetadata?.planExpiresAt;
  const planExpiresLabel = (() => {
    if (!planExpiresRaw || typeof planExpiresRaw !== "string") return null;
    try {
      return new Date(planExpiresRaw).toLocaleDateString(undefined, { dateStyle: "medium" });
    } catch {
      return null;
    }
  })();

  // Allow toggling plan from admin bar
  const setTestPlan = (plan) => {
    if (plan === "off") {
      localStorage.removeItem("oa_admin_plan");
      setAdminPlan(null);
      setShowAdminBar(false);
    } else {
      localStorage.setItem("oa_admin_plan", plan);
      setAdminPlan(plan);
      setShowAdminBar(true);
    }
  };

  // Auth modal state
  const [authModal, setAuthModal] = useState(null); // null | "signin" | "signup" | "upgrade"
  /** Brief modal when user taps a tab their plan path doesn't include (Sprint vs Student Plus). */
  const [pathwayBarrier, setPathwayBarrier] = useState(null); // null | { title, body, suggestTab }

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [showUserProfileModal, setShowUserProfileModal] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [accountMenuOpen]);

  const [compactHeader, setCompactHeader] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = () => setCompactHeader(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const [headerMoreMenuOpen, setHeaderMoreMenuOpen] = useState(false);
  const headerMoreMenuRef = useRef(null);

  useEffect(() => {
    if (!headerMoreMenuOpen) return;
    const onPointerDown = (e) => {
      if (headerMoreMenuRef.current && !headerMoreMenuRef.current.contains(e.target)) {
        setHeaderMoreMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [headerMoreMenuOpen]);

  useEffect(() => {
    if (!compactHeader) setHeaderMoreMenuOpen(false);
  }, [compactHeader]);

  // Stripe return — detect ?checkout=success in URL after payment
  const [checkoutSuccess, setCheckoutSuccess] = useState(null); // null | "sprint" | "pro" | "student_plus"

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    const plan   = params.get("plan");
    if (status === "success" && plan) {
      setCheckoutSuccess(plan);
      // Clean URL so refresh doesn't re-trigger
      window.history.replaceState({}, "", window.location.pathname);
      // Re-fetch Clerk user data so the plan badge + tab locks update immediately
      if (user) {
        setTimeout(() => user.reload(), 1500);
      }
      // Auto-dismiss after 8s
      setTimeout(() => setCheckoutSuccess(null), 8000);
    }
  }, []);

  /** Land timestamp + quick signup funnel (pairs with marketing page analytics). */
  useEffect(() => {
    recordAppLandTimestamp();
  }, []);

  const prevSignedInForAnalyticsRef = useRef(null);
  useEffect(() => {
    if (!isLoaded) return;
    if (prevSignedInForAnalyticsRef.current === null) {
      prevSignedInForAnalyticsRef.current = isSignedIn;
      return;
    }
    if (!prevSignedInForAnalyticsRef.current && isSignedIn) {
      maybeTrackQuickSignupAfterLand(true);
    }
    prevSignedInForAnalyticsRef.current = isSignedIn;
  }, [isLoaded, isSignedIn]);

  // Helper — open sign-in wall when a gated action is attempted
  const requireAuth = (cb) => {
    if (!isSignedIn) { setAuthModal("signin"); return; }
    cb();
  };

  // Helper — open upgrade wall when a paid feature is attempted
  const requirePlan = (tabId, cb) => {
    if (!isSignedIn) { setAuthModal("signin"); return; }
    if (!canAccess(userPlan, tabId, proPlusMarketingInternBridge)) {
      // In Step 6 this will open Stripe checkout — for now, sign-up prompt
      setAuthModal("upgrade");
      return;
    }
    cb();
  };
  const [activeTab, setActiveTab] = useState("coach");
  /** Career Blueprint: enable bottom coach strip only on the results phase (after “See results”). */
  const [careerBlueprintCoachStripEnabled, setCareerBlueprintCoachStripEnabled] = useState(false);
  /** Mock interview: hide text coach + input strip to give the camera/interview more room (esp. mobile). */
  const [alexTextCoachVisible, setAlexTextCoachVisible] = useState(true);
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState("coach");
  const canPractice = canAccess(userPlan, "practice", proPlusMarketingInternBridge);

  useEffect(() => {
    setActiveTab((prev) => {
      if (canAccess(userPlan, prev, proPlusMarketingInternBridge)) return prev;
      const fallback = TABS.find((t) => canAccess(userPlan, t.id, proPlusMarketingInternBridge));
      return fallback?.id ?? "coach";
    });
  }, [userPlan, proPlusMarketingInternBridge]);

  useEffect(() => {
    if (activeTab !== "career_blueprint") setCareerBlueprintCoachStripEnabled(false);
  }, [activeTab]);

  /** Deep-link ?tab=student (BRIDGE) etc. — strip param after apply; respects plan locks. */
  const tabDeepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (!isLoaded || tabDeepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("tab");
    if (raw == null || raw === "") return;
    tabDeepLinkHandledRef.current = true;
    const normalized = raw.trim().toLowerCase().replace(/-/g, "_");
    const tabId = TAB_DEEP_LINK_ALIASES[normalized] ?? normalized;
    const known = TABS.some((t) => t.id === tabId);
    params.delete("tab");
    const rest = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
    if (!known) return;
    setActiveTab((prev) => {
      if (!canAccess(userPlan, tabId, proPlusMarketingInternBridge)) {
        trackLandingEvent("oa_tab_deeplink_blocked", { tab: tabId, plan: userPlan });
        return prev;
      }
      trackLandingEvent("oa_tab_deeplink", { tab: tabId });
      return tabId;
    });
  }, [isLoaded, userPlan, proPlusMarketingInternBridge]);

  useEffect(() => {
    if (!canPractice && mode === "roleplay") setMode("coach");
  }, [canPractice, mode]);
  useEffect(() => {
    if (activeTab !== "alex") setAlexTextCoachVisible(true);
  }, [activeTab]);

  // Personalise welcome message once Clerk has loaded the user
  useEffect(() => {
    if (isLoaded && isSignedIn && userName) {
      setMessages(prev => {
        // Only replace the initial welcome — don't touch if conversation has started
        if (prev.length === 1 && prev[0] === WELCOME_MESSAGE) {
          return [welcomeMessageFor(userName)];
        }
        return prev;
      });
    }
  }, [isLoaded, isSignedIn, userName]);

  const [isDark, setIsDark] = useState(() => {
    const s = localStorage.getItem("offeradvisor_theme");
    return s ? s === "dark" : false;
  });

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);

  // ── Paywall state (track premium feature usage) ──────────────────────────────
  const [premiumFeaturesUsed, setPremiumFeaturesUsed] = useState(0);
  const [showPaywall, setShowPaywall] = useState(false);

  const T = {
    pageBg:         isDark ? "#0a0f1a" : "#f1f5f9",
    headerBg:       isDark ? "#0d1424" : "#ffffff",
    surfaceBg:      isDark ? "#111827" : "#ffffff",
    inputBg:        isDark ? "#0d1424" : "#f8fafc",
    cardBg:         isDark ? "#0d1424" : "#f0f4f8",
    panelBg:        isDark ? "#111827" : "#ffffff",
    border:         isDark ? "#1e293b" : "#d1d9e0",
    textPrimary:    isDark ? "#e2e8f0" : "#0d1117",
    textSecondary:  isDark ? "#94a3b8" : "#24292f",
    textMuted:      isDark ? "#64748b" : "#57606a",
    textHint:       isDark ? "#334155" : "#8c959f",
  };

  // Salary benchmark state
  const [salaryData,     setSalaryData]     = useState(null);
  const [salaryLoading,  setSalaryLoading]  = useState(false);
  const [jobTitle,       setJobTitle]       = useState("");
  const [jobLocation,    setJobLocation]    = useState("");
  const [offeredSalary,  setOfferedSalary]  = useState("");
  const [selectedCurrency, setSelectedCurrency] = useState("USD");
  const [lastRole,       setLastRole]       = useState("");
  const [lastLocation,   setLastLocation]   = useState("");

  /** Apply saved region defaults to Benchmark once on first paint (default US). */
  const benchmarkRegionHydratedRef = useRef(false);
  useLayoutEffect(() => {
    if (benchmarkRegionHydratedRef.current) return;
    benchmarkRegionHydratedRef.current = true;
    setJobLocation(preset.defaultLocation);
    setSelectedCurrency(preset.currency);
  }, [preset.defaultLocation, preset.currency]);

  /** Region switch confirmed — wipe salary modules + coach thread per plan. */
  useEffect(() => {
    if (regionSeq === 0) return;
    setSalaryData(null);
    setSalaryLoading(false);
    setJobTitle("");
    setOfferedSalary("");
    setJobLocation(preset.defaultLocation);
    setSelectedCurrency(preset.currency);
    setLastRole("");
    setLastLocation("");
    setOffer({ base: "", bonus: "", equity: "", equityYears: "4", signing: "", pto: "15" });
    setCounterResult(null);
    setCalcLoading(false);
    const welcomeAfterReset =
      isLoaded && isSignedIn && userName ? welcomeMessageFor(userName) : WELCOME_MESSAGE;
    setMessages([welcomeAfterReset]);
    setLoading(false);
    setInput("");
  }, [regionSeq, preset.defaultLocation, preset.currency, preset.id, isLoaded, isSignedIn, userName]);

  // Calculator state
  const [calcLoading,   setCalcLoading]   = useState(false);
  const [counterResult, setCounterResult] = useState(null);
  const [offer, setOffer] = useState({ base: "", bonus: "", equity: "", equityYears: "4", signing: "", pto: "15" });

  // Tracker state
  const STORAGE_KEY = "offeradvisor_outcomes";
  const [outcomes,     setOutcomes]     = useState([]);
  const [trackerLoading, setTrackerLoading] = useState(false);
  const [outcomeSaved, setOutcomeSaved] = useState(false);
  const [newOutcome,   setNewOutcome]   = useState({ role: "", industry: "", offeredBase: "", finalBase: "", offeredTotal: "", finalTotal: "", tactic: "", note: "" });
  const [stats,        setStats]        = useState({ totalUsers: 0, totalGained: 0, avgGain: 0 });

  const bottomRef     = useRef(null);
  const inputRef      = useRef(null);
  const chatScrollRef = useRef(null);
  const userSentRef   = useRef(false);

  useEffect(() => {
    const seen = localStorage.getItem("offeradvisor_onboarding_seen");
    if (!seen) setShowOnboarding(true);
    loadOutcomes();
  }, []);

  // Scroll to bottom ONLY when the user sends a message.
  // When the AI responds, the user can read without the view jumping.
  useEffect(() => {
    if (userSentRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      userSentRef.current = false;
    }
  }, [messages]);

  const toggleTheme = () => {
    const next = isDark ? "light" : "dark";
    setIsDark(!isDark);
    localStorage.setItem("offeradvisor_theme", next);
  };

  const loadOutcomes = () => {
    try {
      const s = localStorage.getItem(STORAGE_KEY);
      if (s) {
        const d = JSON.parse(s);
        setOutcomes(d.outcomes || []);
        computeStats(d.outcomes || []);
      }
    } catch (e) { setOutcomes([]); }
  };

  const computeStats = (list) => {
    if (!list.length) return;
    const nonZero = (p, f) => { const v = (p || "").trim(); return v !== "" && v !== "0" ? parseFloat(v) : parseFloat(f || 0); };
    const totalGained = list.reduce((s, o) => s + (nonZero(o.finalTotal, o.finalBase) - nonZero(o.offeredTotal, o.offeredBase)), 0);
    setStats({ totalUsers: list.length, totalGained: Math.round(totalGained), avgGain: Math.round(totalGained / list.length) });
  };

  // ── Core send message ────────────────────────────────────────────────────────
  const sendMessage = async (text) => {
    const userText = (text || input || "").trim();
    if (!userText || loading) return false;
    setInput("");

    const newMessages = [...messages, { role: "user", content: userText }];
    setMessages(newMessages);
    setLoading(true);
    userSentRef.current = true; // scroll to bottom for user's own message only

    if (jobTitle) setLastRole(jobTitle);
    if (jobLocation) setLastLocation(jobLocation);

    const useRoleplayPrompt = mode === "roleplay" && canPractice;
    const systemPrompt = useRoleplayPrompt
      ? SYSTEM_PROMPT + "\n\nIMPORTANT: You are now role-playing as a recruiter named Alex. Stay in character. Push back realistically. After each exchange add a brief [Coach Note] with tactical feedback."
      : SYSTEM_PROMPT;

    const apiMessages = newMessages
      .filter((m) => m !== WELCOME_MESSAGE && ["user", "assistant"].includes(m.role))
      .map((m) => ({ role: m.role, content: m.content }));
    if (apiMessages.length > 0 && apiMessages[0].role === "assistant") apiMessages.shift();

    const messagesToSend = apiMessages.length > 0 ? apiMessages : [{ role: "user", content: userText }];

    let succeeded = false;
    try {
      const headers = { "Content-Type": "application/json" };
      if (isSignedIn) {
        const token = await getToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const response = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: JSON.stringify({ system: systemPrompt, messages: messagesToSend, roleplay: useRoleplayPrompt }),
      });
      if (!response.ok) {
        let errBody = {};
        try {
          errBody = await response.json();
        } catch {
          /* ignore */
        }
        if (response.status === 403 && errBody.code === "USAGE_LIMIT") {
          const msg =
            typeof errBody.error === "string"
              ? errBody.error
              : "You've reached your free coaching limit. Upgrade to continue.";
          setMessages([...newMessages, { role: "assistant", content: msg }]);
          setAuthModal("upgrade");
          return false;
        }
        const apiErr =
          typeof errBody.error === "string" && errBody.error.trim()
            ? errBody.error.trim()
            : null;
        throw new Error(apiErr || `HTTP ${response.status}`);
      }
      const data = await response.json();
      const reply = data.content?.[0]?.text || "Something went wrong. Please try again.";
      setMessages([...newMessages, { role: "assistant", content: reply }]);
      succeeded = true;
    } catch (e) {
      const detail =
        e instanceof Error && e.message && !/^HTTP \d+/.test(e.message)
          ? e.message
          : "Something went wrong. Please try again.";
      setMessages([...newMessages, { role: "assistant", content: detail }]);
    } finally {
      setLoading(false);
      if (activeTab === "coach") inputRef.current?.focus();
    }
    return succeeded;
  };

  /** Students hub CTAs call this so replies are visible (Coach tab or inline transcript for Student Plus). Returns whether the assistant reply succeeded. */
  const sendCoachFromStudentHub = async (text) => {
    if (canAccess(userPlan, "coach", proPlusMarketingInternBridge)) {
      setActiveTab("coach");
    }
    return sendMessage(text);
  };

  /** Career Blueprint tab: guests get one coach reply per browser; then sign-in CTA (mirrors Free one-reply UX). */
  const sendCareerBlueprintCoach = async (text) => {
    if (!isSignedIn && guestCareerBlueprintCoachUsed()) {
      setAuthModal("signin");
      return false;
    }
    const ok = await sendCoachFromStudentHub(text);
    if (!isSignedIn && ok) markGuestCareerBlueprintCoachUsed();
    return ok;
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  // ── Salary lookup ────────────────────────────────────────────────────────────
  const lookupSalary = async () => {
    if (!jobTitle.trim()) return;
    setSalaryLoading(true);
    setSalaryData(null);
    const locLower = jobLocation.toLowerCase();
    const autoCurrency =
      locLower.includes("uk") || locLower.includes("london") || locLower.includes("england") || locLower.includes("manchester") || locLower.includes("edinburgh") || locLower.includes("glasgow") ? "GBP"
      : locLower.includes("india") || locLower.includes("bangalore") || locLower.includes("bengaluru") || locLower.includes("mumbai") || locLower.includes("delhi") || locLower.includes("hyderabad") || locLower.includes("pune") ? "INR"
      : locLower.includes("europe") || locLower.includes("germany") || locLower.includes("france") || locLower.includes("berlin") || locLower.includes("paris") ? "EUR"
      : locLower.includes("canada") || locLower.includes("toronto") || locLower.includes("vancouver") ? "CAD"
      : locLower.includes("australia") || locLower.includes("sydney") || locLower.includes("melbourne") ? "AUD"
      : locLower.includes("singapore") ? "SGD"
      : locLower.includes("dubai") || locLower.includes("uae") ? "AED"
      : selectedCurrency;
    setSelectedCurrency(autoCurrency);
    setLastRole(jobTitle);
    setLastLocation(jobLocation);
    try {
      // Get the Clerk token before making the request
      const token = await getToken();
      const res = await fetch("/api/salary", {
        method: "POST",
        headers: { "Content-Type": "application/json",
				"Authorization": `Bearer ${token}`		},
        body: JSON.stringify({ jobTitle: jobTitle.trim(), location: jobLocation.trim() || preset.apiFallbackLocation, offeredSalary: offeredSalary ? parseFloat(offeredSalary) : null, currency: autoCurrency }),
      });
      const data = await res.json();
      setSalaryData(data);
      if (data.median) {
        const sym = data.currencySymbol || getCurrencySymbol(autoCurrency);
        await sendMessage(`[Market Data] ${data.occupation} in ${data.location}: 25th=${sym}${data.p25?.toLocaleString()}, Median=${sym}${data.median?.toLocaleString()}, 75th=${sym}${data.p75?.toLocaleString()}. ${offeredSalary ? `Offer of ${sym}${parseFloat(offeredSalary).toLocaleString()} is ${data.percentileRating} — ${data.negotiationStrength} leverage. ` : ""}Source: ${data.source}`);
        // Send benchmark email summary
        if (isSignedIn && user?.emailAddresses?.[0]?.emailAddress) {
          sendSessionSummaryEmail({
            userEmail: user.emailAddresses[0].emailAddress,
            userName: user.firstName || "User",
            sessionType: "benchmark",
            role: jobTitle,
            location: jobLocation || preset.apiFallbackLocation,
            average: data.median,
            p25: data.p25,
            p75: data.p75,
            currencySymbol: data.currencySymbol || sym,
          }).catch(e => console.error("Benchmark email error:", e));
        }
      }
    } catch (e) { console.error("Salary error:", e); }
    finally { setSalaryLoading(false); }
  };

  // ── Counter calculator ───────────────────────────────────────────────────────
  const calculateCounter = async () => {
    if (!offer.base) return;
    setCalcLoading(true);
    setCounterResult(null);
    try {
      const base = parseFloat(offer.base) || 0;
      const bonusPct = parseFloat(offer.bonus) || 0;
      const equityTotal = parseFloat(offer.equity) || 0;
      const equityYears = parseFloat(offer.equityYears) || 4;
      const signing = parseFloat(offer.signing) || 0;
      const annualBonus = base * (bonusPct / 100);
      const annualEquity = equityTotal / equityYears;
      const totalAnnual = base + annualBonus + annualEquity;
      const total4Year = totalAnnual * 4 + signing;
      const counterBase = Math.round((base * 1.15) / 1000) * 1000;
      const counterBonus = bonusPct > 0 ? Math.min(bonusPct + 5, 30) : 0;
      const counterEquity = equityTotal > 0 ? Math.round((equityTotal * 1.25) / 1000) * 1000 : 0;
      const counterSigning = signing > 0 ? Math.round((signing * 1.5) / 1000) * 1000 : Math.round((base * 0.1) / 1000) * 1000;
      const counterAnnualBonus = counterBase * (counterBonus / 100);
      const counterAnnualEquity = counterEquity / equityYears;
      const counterTotalAnnual = counterBase + counterAnnualBonus + counterAnnualEquity;
      const counterTotal4Year = counterTotalAnnual * 4 + counterSigning;
      const fourYearGap = counterTotal4Year - total4Year;
      const calcHeaders = { "Content-Type": "application/json" };
      if (isSignedIn) {
        const token = await getToken();
        if (token) calcHeaders.Authorization = `Bearer ${token}`;
      }
      const aiRes = await fetch("/api/chat", {
        method: "POST",
        headers: calcHeaders,
        body: JSON.stringify({ system: "You are an elite salary negotiation coach. Write a sharp strategy in 3 short sections: 1. YOUR LEVERAGE 2. COUNTER SCRIPT (exact words) 3. FALLBACK MOVE", messages: [{ role: "user", content: `Offer: Base $${base.toLocaleString()}, Bonus ${bonusPct}%, Equity $${equityTotal.toLocaleString()}/${equityYears}yr, Signing $${signing.toLocaleString()}. Counter: Base $${counterBase.toLocaleString()}, Signing $${counterSigning.toLocaleString()}. 4yr gain: $${fourYearGap.toLocaleString()}.` }] }),
      });
      if (!aiRes.ok) {
        let errBody = {};
        try {
          errBody = await aiRes.json();
        } catch {
          /* ignore */
        }
        if (aiRes.status === 403 && errBody.code === "USAGE_LIMIT") {
          setAuthModal("upgrade");
          throw new Error(errBody.error || "Coaching limit reached");
        }
        throw new Error(`HTTP ${aiRes.status}`);
      }
      const aiData = await aiRes.json();
      setCounterResult({ current: { base, annualBonus, annualEquity, signing, totalAnnual, total4Year }, counter: { base: counterBase, annualBonus: counterAnnualBonus, annualEquity: counterAnnualEquity, signing: counterSigning, totalAnnual: counterTotalAnnual, total4Year: counterTotal4Year }, gap: { annual: counterTotalAnnual - totalAnnual, fourYear: fourYearGap }, strategy: aiData.content?.[0]?.text || "" });
      // Send counter-offer email summary
      if (isSignedIn && user?.emailAddresses?.[0]?.emailAddress) {
        sendSessionSummaryEmail({
          userEmail: user.emailAddresses[0].emailAddress,
          userName: user.firstName || "User",
          sessionType: "counter_offer",
          baseOffer: base,
          proposedCounter: counterBase,
          fourYearProjection: [
            { salary: counterTotalAnnual, cumulative: counterTotalAnnual },
            { salary: counterTotalAnnual, cumulative: counterTotalAnnual * 2 },
            { salary: counterTotalAnnual, cumulative: counterTotalAnnual * 3 },
            { salary: counterTotalAnnual, cumulative: counterTotalAnnual * 4 + counterSigning },
          ],
          totalAdditionalCompensation: fourYearGap,
        }).catch(e => console.error("Counter-offer email error:", e));
      }
      await sendMessage(`[Counter Calculated] Current: $${totalAnnual.toLocaleString()}/yr. Counter: $${counterTotalAnnual.toLocaleString()}/yr. That's $${fourYearGap.toLocaleString()} more over 4 years. What's my best opening line?`);
    } catch (e) { console.error("Calc error:", e); }
    finally { setCalcLoading(false); }
  };

  // ── Save outcome ─────────────────────────────────────────────────────────────
  const saveOutcome = async () => {
    if (!newOutcome.role || !newOutcome.finalBase) return;
    setTrackerLoading(true);
    try {
      let existing = [];
      try { const s = localStorage.getItem(STORAGE_KEY); if (s) existing = JSON.parse(s).outcomes || []; } catch (e) {}
      const nonZero = (p, f) => { const v = (p || "").trim(); return v !== "" && v !== "0" ? parseFloat(v) : parseFloat(f || 0); };
      const entry = { ...newOutcome, id: Date.now().toString(), date: new Date().toLocaleDateString("en-US", { month: "short", year: "numeric" }), gained: Math.round(nonZero(newOutcome.finalTotal, newOutcome.finalBase) - nonZero(newOutcome.offeredTotal, newOutcome.offeredBase)) };
      const updated = [entry, ...existing];
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ outcomes: updated }));
      setOutcomes(updated);
      computeStats(updated);
      setOutcomeSaved(true);
      setNewOutcome({ role: "", industry: "", offeredBase: "", finalBase: "", offeredTotal: "", finalTotal: "", tactic: "", note: "" });
      await sendMessage(`Win logged! ${entry.role}${entry.industry ? ` (${entry.industry})` : ""}. Negotiated ${entry.gained > 0 ? `$${entry.gained.toLocaleString()}` : "a better package"} more. What should I know for my next negotiation?`);
      setTimeout(() => setOutcomeSaved(false), 3000);
    } catch (e) { console.error("Save error:", e); }
    finally { setTrackerLoading(false); }
  };

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    localStorage.setItem("offeradvisor_onboarding_seen", "true");
  };

  const onboardingSlides = [
    {
      title: "Welcome to OfferAdvisor",
      body: `AI negotiation coaching for professionals — plus ${BRIDGE_TAB_SHORT_LABEL} (${BRIDGE_EXPANDED}), the student & new-grad workspace for first offers, paths, career exploration, and campus verification when your school partners with us.`,
      cta: "How does it work?",
    },
    { title: "Start by sharing your offer", body: "Type anything about your situation in the chat. Role, company, offer numbers. The coach asks the right questions.", cta: "Got it" },
    {
      title: `Students · ${BRIDGE_TAB_SHORT_LABEL} & campus`,
      body: `Open ${BRIDGE_TAB_LABEL} for market checks on one or two offers, a five-year snapshot, Career path explorer, and School access with your campus email or invite code — built around ${BRIDGE_EXPANDED} as you move toward your first role.`,
      cta: "Next",
    },
    { title: "Benchmark your numbers", body: "Use the Benchmark tab to see where your offer sits against market ranges — by role, city, and country.", cta: "Makes sense" },
    { title: "Build your counter-offer", body: "The Calculate tab shows exactly what to counter with and your 4-year financial gain if you negotiate.", cta: "Love it" },
    { title: "Practice the conversation", body: "Switch to Practice and the AI plays your recruiter. Get coached after every exchange.", cta: "Let's go" },
  ];

  // ── Shared style helpers ──────────────────────────────────────────────────────
  const inputStyle  = { width: "100%", padding: "0.55rem 0.78rem", background: T.inputBg, border: `1px solid ${T.border}`, borderRadius: "8px", color: T.textPrimary, fontSize: "0.86rem", fontFamily: "inherit", boxSizing: "border-box" };
  const selectStyle = { ...inputStyle };
  const primaryBtn  = (active, grad = "#1d4ed8") => ({ padding: "0.48rem 1.15rem", borderRadius: "8px", border: "none", background: active ? grad : T.border, color: active ? "white" : T.textMuted, fontSize: "0.82rem", cursor: active ? "pointer" : "not-allowed", fontFamily: "inherit", fontWeight: 500 });
  const symDisplay  = salaryData?.currencySymbol || getCurrencySymbol(selectedCurrency);

  // ── Paywall Modal Component ───────────────────────────────────────────────────
  const PaywallModal = () => (
    <div style={{
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: "rgba(0,0,0,0.5)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000,
      padding: "1rem",
    }}>
      <div style={{
        background: T.surfaceBg,
        borderRadius: "16px",
        padding: "2rem",
        maxWidth: "560px",
        width: "100%",
        textAlign: "center",
        boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
      }}>
        {/* Header */}
        <h2 style={{ color: "#1d4ed8", marginBottom: "0.5rem", fontSize: "1.4rem", fontWeight: 700 }}>
          See Your 4-Year Gain 📈
        </h2>

        {/* Description */}
        <p style={{ color: T.textSecondary, marginBottom: "1.5rem", fontSize: "0.95rem", lineHeight: 1.6 }}>
          Your counter offer could be worth <strong>$500K+</strong> over 4 years — unlock the full calculator to see exact numbers.
          <br />
          <span style={{ fontSize: "0.88rem", opacity: 0.95 }}><strong>Students:</strong> open <strong>{BRIDGE_TAB_LABEL}</strong> ({BRIDGE_EXPANDED}) for offer benchmarks &amp; career paths; universities verify campus access there.</span>
        </p>

        {/* Price highlight */}
        <div style={{
          background: "#f0f4ff",
          border: "2px solid #3b82f6",
          padding: "1.5rem",
          borderRadius: "12px",
          marginBottom: "1.5rem",
        }}>
          <div style={{ fontSize: "0.85rem", color: "#1d4ed8", marginBottom: "0.5rem", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.5px" }}>Student Plus — BRIDGE for students (USD)</div>
          <div style={{ fontSize: "2rem", fontWeight: 700, color: "#1d4ed8" }}>$19.99+</div>
          <div style={{ fontSize: "0.8rem", color: "#666", marginTop: "0.25rem" }}>BRIDGE workspace · Sprint &amp; Pro are for professional negotiation tools</div>
        </div>

        {/* Plan options */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem", marginBottom: "1.5rem" }}>
          <div style={{
            textAlign: "left",
            padding: "0.85rem",
            background: "rgba(13,148,136,0.08)",
            borderRadius: "10px",
            border: "1px solid rgba(13,148,136,0.35)",
          }}>
            <div style={{ fontSize: "0.72rem", color: "#0f766e", marginBottom: "0.35rem", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.5px" }}>Student Plus · BRIDGE</div>
            <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "#0f766e" }}>$19.99</div>
            <div style={{ fontSize: "0.78rem", color: T.textSecondary, lineHeight: 1.45, marginTop: "0.25rem" }}>Students &amp; new grads · USD · 30 days · invite codes for campus pricing</div>
          </div>
          {/* Offer Sprint */}
          <div style={{
            textAlign: "left",
            padding: "1rem",
            background: T.cardBg,
            borderRadius: "10px",
            border: `1px solid ${T.border}`,
          }}>
            <div style={{ fontSize: "0.75rem", color: T.textMuted, marginBottom: "0.5rem", textTransform: "uppercase", fontWeight: 600, letterSpacing: "0.5px" }}>Offer Sprint</div>
            <div style={{ fontSize: "0.9rem", color: T.textSecondary, lineHeight: 1.6 }}>
              <div>✓ Full calculator</div>
              <div>✓ 4-year projection</div>
              <div>✓ AI role-play</div>
              <div>✓ 30 days from purchase</div>
            </div>
          </div>

          {/* Offer in Hand (highlighted) */}
          <div style={{
            textAlign: "left",
            padding: "1rem",
            background: "#f0f4ff",
            borderRadius: "10px",
            border: "2px solid #3b82f6",
          }}>
            <div style={{ fontSize: "0.75rem", color: "#1d4ed8", marginBottom: "0.5rem", textTransform: "uppercase", fontWeight: 700, letterSpacing: "0.5px" }}>Offer in Hand</div>
            <div style={{ fontSize: "0.9rem", color: "#1d4ed8", fontWeight: 500, lineHeight: 1.6 }}>
              <div>✓ Everything in Sprint</div>
              <div style={{ fontWeight: 700, marginTop: "0.5rem" }}>✓ No expiry</div>
              <div>{"✓ Templates, Playbook & History tabs"}</div>
              <div style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: "0.5rem" }}>$49</div>
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <button
          onClick={() => {
            setShowPaywall(false);
            setAuthModal(isSignedIn ? "upgrade" : "signup");
          }}
          style={{
            width: "100%",
            background: "#1d4ed8",
            color: "white",
            padding: "0.85rem",
            borderRadius: "10px",
            border: "none",
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "0.95rem",
            marginBottom: "0.75rem",
            fontFamily: "inherit",
            transition: "background 0.2s",
          }}
          onMouseEnter={(e) => e.currentTarget.style.background = "#1e40af"}
          onMouseLeave={(e) => e.currentTarget.style.background = "#1d4ed8"}
        >
          Unlock plans — Student Plus (students · BRIDGE) · Sprint · Pro
        </button>

        <button
          onClick={() => setShowPaywall(false)}
          style={{
            width: "100%",
            background: "transparent",
            color: T.textSecondary,
            padding: "0.75rem",
            borderRadius: "10px",
            border: `1px solid ${T.border}`,
            fontWeight: 600,
            cursor: "pointer",
            fontSize: "0.95rem",
            fontFamily: "inherit",
          }}
        >
          Back to calculator
        </button>

        {/* Footer note */}
        <p style={{ marginTop: "1.5rem", fontSize: "0.8rem", color: T.textMuted }}>
          💳 No subscriptions. No recurring charges. One-time payment only.
        </p>
      </div>
    </div>
  );

  /** Shared text coach thread (same `messages` state as Share offer) — also shown on Mock interview. */
  const coachMessageList = () => (
    <>
      {messages.map((msg, i) => (
        <div key={i} style={{ display: "flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start", animation: "fadeIn 0.2s ease" }}>
          {msg.role === "assistant" && (
            <div style={{ width: 26, height: 26, borderRadius: "7px", background: "#1d4ed8", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginRight: "0.5rem", marginTop: "0.1rem" }}>
              <svg width="15" height="15" viewBox="0 0 32 32" fill="none"><path d="M8 21L16 10L24 21" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" /><circle cx="16" cy="10" r="2.2" fill="#60a5fa" /></svg>
            </div>
          )}
          <div style={{ maxWidth: "min(92%, 52rem)", padding: msg.role === "user" ? "0.55rem 0.85rem" : "0.85rem 1rem", borderRadius: msg.role === "user" ? "14px 14px 4px 14px" : "4px 14px 14px 14px", background: msg.role === "user" ? "#1d4ed8" : T.surfaceBg, border: msg.role === "assistant" ? `1px solid ${T.border}` : "none" }}>
            {msg.role === "user"
              ? <p style={{ margin: 0, fontSize: "0.92rem", color: "white", lineHeight: 1.65 }}>{msg.content}</p>
              : <MarkdownText text={msg.content} T={T} isDark={isDark} />}
          </div>
        </div>
      ))}
      {loading && (
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", animation: "fadeIn 0.2s ease" }}>
          <div style={{ width: 26, height: 26, borderRadius: "7px", background: "#1d4ed8", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="15" height="15" viewBox="0 0 32 32" fill="none"><path d="M8 21L16 10L24 21" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" /><circle cx="16" cy="10" r="2.2" fill="#60a5fa" /></svg>
          </div>
          <div style={{ display: "flex", gap: "4px", padding: "0.65rem 0.85rem", background: T.surfaceBg, borderRadius: "4px 14px 14px 14px", border: `1px solid ${T.border}` }}>
            {[0, 1, 2].map((n) => <div key={n} style={{ width: 6, height: 6, borderRadius: "50%", background: "#3b82f6", animation: `pulse 1.2s ease-in-out ${n * 0.2}s infinite` }} />)}
          </div>
        </div>
      )}
      {messages.length > 2 && !loading && (lastRole || jobTitle) && (
        <div style={{ paddingLeft: "38px" }}>
          <a href={`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(lastRole || jobTitle)}&location=${encodeURIComponent(lastLocation || jobLocation || "")}&f_TPR=r604800`} target="_blank" rel="noopener noreferrer"
            style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.35rem 0.85rem", borderRadius: "16px", border: `1px solid ${T.border}`, background: "transparent", color: T.textMuted, fontSize: "0.71rem", textDecoration: "none", fontFamily: "inherit" }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = "#0077b5"; e.currentTarget.style.color = "#0077b5"; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = T.border; e.currentTarget.style.color = T.textMuted; }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="#0077b5" style={{ flexShrink: 0 }}><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
            See jobs paying more for {lastRole || jobTitle} →
          </a>
        </div>
      )}
      <div ref={bottomRef} />
    </>
  );

  // ── Render tab content ────────────────────────────────────────────────────────
  const renderTabContent = () => {
    const practiceUnlocked = canAccess(userPlan, "practice", proPlusMarketingInternBridge);
    if (!canAccess(userPlan, activeTab, proPlusMarketingInternBridge)) {
      const tab = TABS.find((t) => t.id === activeTab);
      const pathway = pathwayTabBlocked(userPlan, activeTab, proPlusMarketingInternBridge);

      let title = tab?.label || "Premium feature";
      let description = "";
      let primaryAction = null;
      let hidePricingFootnote = false;

      if (pathway && isProfessionalPaidPlan(userPlan) && activeTab === "student") {
        title = `${BRIDGE_TAB_LABEL} isn't on Sprint / Pro`;
        description =
          `Offer Sprint and Offer in Hand focus on negotiation workflows — Share offer, Benchmark, Calculator, Practice, and Log win. ${BRIDGE_TAB_LABEL} (${BRIDGE_EXPANDED}) is for Student Plus and for signed-out or Free exploration.`;
        primaryAction = {
          label: "Go to Share offer →",
          onClick: () => setActiveTab("coach"),
        };
        hidePricingFootnote = true;
      } else if (pathway && isStudentPaidPlan(userPlan)) {
        title = `Student Plus — ${BRIDGE_TAB_LABEL} only`;
        description =
          `Your plan unlocks ${BRIDGE_TAB_LABEL} and Career Blueprint (benchmarks, compare offers, paths, campus verification). Upgrade to Offer Sprint or Offer in Hand for Share offer, Benchmark, Calculator, Practice, Log win, and Pro-only tools.`;
        primaryAction = {
          label: "View upgrade options →",
          onClick: () => setAuthModal("upgrade"),
        };
      } else if (activeTab === "alex") {
        description = isSignedIn
          ? "Voice mock interview with Alex (camera preview + live audio) is included with Offer in Hand (Pro). Upgrade to unlock."
          : "Sign in, then upgrade to Offer in Hand (Pro) to use the voice mock interview with Alex.";
      } else if (!isSignedIn) {
        description =
          `Create a free account. Student Plus ($19.99) unlocks ${BRIDGE_TAB_LABEL}; Offer Sprint ($29) unlocks Share offer and negotiation tools; Pro ($49) adds lifetime professional tools. Free accounts can explore Share offer, Career Blueprint, and ${BRIDGE_TAB_LABEL} at starter limits.`;
      } else {
        description =
          `Offer Sprint ($29) or Pro ($49) unlock Benchmark, Calculator, Practice, Log win, and Pro extras. Student Plus is for students — ${BRIDGE_TAB_SHORT_LABEL} workspace only — upgrade if you need professional negotiation tabs.`;
      }

      return (
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <LockScreen
            title={title}
            description={description}
            T={T}
            isSignedIn={isSignedIn}
            onUpgrade={() => setAuthModal(isSignedIn ? "upgrade" : "signup")}
            primaryAction={primaryAction}
            hidePricingFootnote={hidePricingFootnote}
          />
          <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId={activeTab} />
        </div>
      );
    }

    switch (activeTab) {
      // ── COACH TAB — full chat ─────────────────────────────────────────────
      case "coach": {
        const coachHasUserTurn = messages.some((m) => m.role === "user");
        const heroHeadingPlain =
          isSignedIn && userName ? `Welcome back, ${userName}` : COACH_HEADING_NEW_USER;
        const heroTitleMarkdown = `# ${heroHeadingPlain}\n\n${COACH_TAGLINE}`;

        const promptBar = (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.4rem",
              justifyContent: coachHasUserTurn ? "flex-start" : "center",
            }}
          >
            {PROMPTS.coach.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => sendMessage(p)}
                style={{
                  padding: "0.42rem 0.95rem",
                  borderRadius: "999px",
                  border: `1px solid ${T.border}`,
                  background: coachHasUserTurn ? "transparent" : T.cardBg,
                  color: T.textSecondary,
                  fontSize: "0.78rem",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontWeight: 500,
                }}
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                if (!practiceUnlocked) {
                  setAuthModal(isSignedIn ? "upgrade" : "signup");
                  return;
                }
                setMode((m) => (m === "roleplay" ? "coach" : "roleplay"));
                setMessages((prev) => [
                  ...prev,
                  {
                    role: "assistant",
                    content:
                      mode === "coach"
                        ? "**Role-play mode on.** I'm Alex, your recruiter. What role are we discussing?"
                        : "**Coach mode restored.** What do you want to work on?",
                  },
                ]);
                setActiveTab("coach");
              }}
              style={{
                padding: "0.42rem 0.95rem",
                borderRadius: "999px",
                border: `1px solid ${practiceUnlocked && mode === "roleplay" ? "#7c3aed" : T.border}`,
                background:
                  practiceUnlocked && mode === "roleplay" ? "rgba(124,58,237,0.12)" : coachHasUserTurn ? "transparent" : T.cardBg,
                color: practiceUnlocked && mode === "roleplay" ? "#a78bfa" : T.textMuted,
                fontSize: "0.78rem",
                cursor: "pointer",
                fontFamily: "inherit",
                fontWeight: practiceUnlocked && mode === "roleplay" ? 600 : 500,
              }}
            >
              {practiceUnlocked && mode === "roleplay" ? "🎭 Role-play ON" : "🎭 Role-play mode"}
            </button>
          </div>
        );

        const composerCard = (
          <div
            style={{
              maxWidth: OA_CONTENT_MAX_PRIMARY,
              margin: "0 auto",
              width: "100%",
              display: "flex",
              gap: "0.55rem",
              alignItems: "flex-end",
              background: T.surfaceBg,
              border: `1px solid ${T.border}`,
              borderRadius: coachHasUserTurn ? "12px" : "20px",
              padding: coachHasUserTurn ? "0.5rem 0.5rem 0.5rem 0.85rem" : "0.85rem 1rem",
              boxShadow: coachHasUserTurn
                ? undefined
                : isDark
                  ? "0 20px 60px rgba(0,0,0,0.35)"
                  : "0 16px 48px rgba(15,23,42,0.08)",
            }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder={
                practiceUnlocked && mode === "roleplay"
                  ? "Speak to the recruiter, Alex..."
                  : coachHasUserTurn
                    ? "Describe your offer or ask anything..."
                    : "Tell me about your role, company, numbers, and leverage…"
              }
              rows={coachHasUserTurn ? 1 : 3}
              style={{
                flex: 1,
                background: "transparent",
                border: "none",
                color: T.textPrimary,
                fontSize: "0.95rem",
                fontFamily: "inherit",
                lineHeight: 1.55,
                maxHeight: coachHasUserTurn ? 120 : 200,
                minHeight: coachHasUserTurn ? undefined : "5.25rem",
                overflowY: "auto",
                resize: "none",
                outline: "none",
              }}
              onInput={(e) => {
                if (coachHasUserTurn) {
                  e.target.style.height = "auto";
                  e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
                }
              }}
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={!input.trim() || loading}
              style={{
                width: coachHasUserTurn ? 32 : 44,
                height: coachHasUserTurn ? 32 : 44,
                borderRadius: "10px",
                border: "none",
                background: input.trim() && !loading ? "#1d4ed8" : T.border,
                color: input.trim() && !loading ? "white" : T.textMuted,
                cursor: input.trim() && !loading ? "pointer" : "not-allowed",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1rem",
                flexShrink: 0,
              }}
            >
              ↑
            </button>
          </div>
        );

        const legalFoot = (
          <p
            style={{
              textAlign: "center",
              color: T.textHint,
              fontSize: "0.68rem",
              marginTop: "0.45rem",
              maxWidth: OA_CONTENT_MAX_PRIMARY,
              marginLeft: "auto",
              marginRight: "auto",
              lineHeight: 1.45,
            }}
          >
            AI coaching — not a substitute for professional financial or legal advice
          </p>
        );

        return (
          <>
            {coachHasUserTurn ? (
              <>
                <div style={{ flex: 1, overflowY: "auto", padding: `1.15rem ${OA_PAGE_PAD_X}`, minHeight: 0 }}>
                  <div
                    style={{
                      maxWidth: OA_CONTENT_MAX_PRIMARY,
                      margin: "0 auto",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.9rem",
                    }}
                  >
                    {coachMessageList()}
                  </div>
                </div>

                {!isSignedIn && messages.length >= 3 && (
                  <div
                    style={{
                      margin: "0 1rem 0.75rem",
                      maxWidth: OA_CONTENT_MAX_PRIMARY,
                      width: "calc(100% - 2rem)",
                      alignSelf: "center",
                    }}
                  >
                    <div
                      style={{
                        padding: "0.85rem 1rem",
                        background: isDark ? "rgba(29,78,216,0.08)" : "#EFF6FF",
                        border: "1px solid rgba(29,78,216,0.2)",
                        borderRadius: "10px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.75rem",
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "0.82rem", fontWeight: 500, color: T.textPrimary, marginBottom: "2px" }}>
                          Save your coaching session
                        </div>
                        <div style={{ fontSize: "0.74rem", color: T.textSecondary }}>
                          Sign up free to continue — your conversation won't be lost.
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => setAuthModal("signin")}
                          style={{
                            padding: "0.38rem 0.85rem",
                            borderRadius: "8px",
                            border: `1px solid ${T.border}`,
                            background: "transparent",
                            color: T.textSecondary,
                            fontSize: "0.75rem",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          Sign in
                        </button>
                        <button
                          type="button"
                          onClick={() => setAuthModal("signup")}
                          style={{
                            padding: "0.38rem 0.85rem",
                            borderRadius: "8px",
                            border: "none",
                            background: "#1d4ed8",
                            color: "white",
                            fontSize: "0.75rem",
                            cursor: "pointer",
                            fontFamily: "inherit",
                            fontWeight: 500,
                          }}
                        >
                          Sign up free →
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ padding: `0 ${OA_PAGE_PAD_X} 0.5rem`, maxWidth: OA_CONTENT_MAX_PRIMARY, margin: "0 auto", width: "100%" }}>
                  {promptBar}
                </div>

                <div style={{ padding: `0.45rem ${OA_PAGE_PAD_X} 1rem`, borderTop: `1px solid ${T.border}`, background: T.headerBg }}>
                  {composerCard}
                  {legalFoot}
                </div>
              </>
            ) : (
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  minHeight: 0,
                  overflowY: "auto",
                  padding: `clamp(1.25rem, 4vh, 2rem) ${OA_PAGE_PAD_X} 1.25rem`,
                }}
              >
                <div
                  style={{
                    width: "100%",
                    maxWidth: OA_CONTENT_MAX_PRIMARY,
                    margin: "0 auto",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "1.25rem",
                  }}
                >
                  <div style={{ width: "100%", textAlign: "center", maxWidth: "52rem" }}>
                    <MarkdownText text={heroTitleMarkdown} T={T} isDark={isDark} />
                  </div>

                  <div style={{ width: "100%", maxWidth: "40rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                    {promptBar}
                    {composerCard}
                  </div>

                  <div
                    style={{
                      width: "100%",
                      maxWidth: "38rem",
                      textAlign: "left",
                      marginTop: "0.25rem",
                      color: T.textSecondary,
                      fontSize: "0.88rem",
                      lineHeight: 1.55,
                    }}
                  >
                    <MarkdownText text={COACH_BODY_AFTER_CHAT} T={T} isDark={isDark} />
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab("student")}
                    style={{
                      padding: "0.45rem 1rem",
                      borderRadius: "999px",
                      border: isDark ? "1px solid rgba(45,212,191,0.5)" : "1px solid #0d9488",
                      background: isDark ? "rgba(13,148,136,0.2)" : "rgba(13,148,136,0.12)",
                      color: isDark ? "#5eead4" : "#0f766e",
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      boxShadow: isDark ? "none" : "0 1px 2px rgba(15,118,110,0.08)",
                    }}
                  >
                    Open {BRIDGE_TAB_LABEL} →
                  </button>

                  {legalFoot}
                </div>
              </div>
            )}
          </>
        );
      }

      // ── STUDENTS TAB — fresh grad MVP scaffold ───────────────────────────────
      case "student": return (
        <>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
              <StudentMvpTab
                T={T}
                userPlan={userPlan}
                onSignIn={() => setAuthModal("signin")}
                onDiscussWithCoach={sendCoachFromStudentHub}
              />
            </div>
            {!canAccess(userPlan, "coach", proPlusMarketingInternBridge) && (messages.some((m) => m.role === "user") || loading) ? (
              <div
                style={{
                  flexShrink: 0,
                  borderTop: `1px solid ${T.border}`,
                  maxHeight: "min(42vh, 380px)",
                  overflowY: "auto",
                  padding: `0.65rem ${OA_PAGE_PAD_X}`,
                  background: T.headerBg,
                }}
              >
                <div
                  style={{
                    fontSize: "0.62rem",
                    color: T.textMuted,
                    marginBottom: "0.45rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  Coach (this tab)
                </div>
                <div style={{ maxWidth: OA_CONTENT_MAX_PRIMARY, margin: "0 auto", display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                  {coachMessageList()}
                </div>
              </div>
            ) : null}
          </div>
          <ChatStrip onSend={sendCoachFromStudentHub} loading={loading} T={T} tabId="student" />
        </>
      );

      // ── BENCHMARK TAB ─────────────────────────────────────────────────────
      case "benchmark": return (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: `1.25rem ${OA_PAGE_PAD_X}` }}>
            <div style={{ maxWidth: OA_CONTENT_MAX_SECONDARY, margin: "0 auto" }}>
              <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.3rem", color: T.textPrimary, marginBottom: "0.3rem" }}>Salary benchmark</h2>
              <p style={{ fontSize: "0.82rem", color: T.textSecondary, marginBottom: "1.25rem", lineHeight: 1.6 }}>Enter your role and location to see exactly where your offer sits against real market data. Supports US (BLS), UK (ONS), India, and more. Currency is auto-detected from location.</p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", marginBottom: "0.5rem" }}>
                <div>
                  <div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Job title *</div>
                  <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Product Manager" style={inputStyle} />
                </div>
                <div>
                  <div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Location</div>
                  <input value={jobLocation} onChange={(e) => setJobLocation(e.target.value)} placeholder="e.g. London UK · Bangalore India · Austin TX" style={inputStyle} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: "0.5rem", marginBottom: "0.75rem" }}>
                <div>
                  <div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Currency</div>
                  <select value={selectedCurrency} onChange={(e) => setSelectedCurrency(e.target.value)} style={selectStyle}>
                    {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Offered salary ({getCurrencySymbol(selectedCurrency)}){selectedCurrency === "INR" && <span style={{ color: T.textHint }}> — annual CTC e.g. 1200000 for 12 LPA</span>}</div>
                  <input value={offeredSalary} onChange={(e) => setOfferedSalary(e.target.value)} placeholder={selectedCurrency === "INR" ? "e.g. 1200000" : selectedCurrency === "GBP" ? "e.g. 55000" : "e.g. 95000"} type="number" style={inputStyle} />
                </div>
              </div>
              <button onClick={lookupSalary} disabled={!jobTitle.trim() || salaryLoading} style={primaryBtn(jobTitle.trim() && !salaryLoading)}>
                {salaryLoading ? "Looking up..." : "Get market data →"}
              </button>

              {salaryData && !salaryLoading && (
                <div style={{ marginTop: "1.25rem", borderTop: `1px solid ${T.border}`, paddingTop: "1rem", animation: "fadeIn 0.2s ease" }}>
                  <div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "0.65rem" }}>{salaryData.occupation} · {salaryData.location} · {salaryData.source}</div>
                  {(() => {
                    const methodologyLine = salaryBenchmarkMethodologyLine(salaryData);
                    return methodologyLine ? (
                      <p style={{ fontSize: "0.72rem", color: T.textSecondary, margin: "0 0 0.65rem", lineHeight: 1.55 }}>
                        {methodologyLine}
                      </p>
                    ) : null;
                  })()}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem", marginBottom: "0.65rem" }}>
                    {[{ label: "25th percentile", value: salaryData.p25, color: "#f59e0b" }, { label: "Median (50th)", value: salaryData.median, color: "#3b82f6" }, { label: "75th percentile", value: salaryData.p75, color: "#10b981" }].map(({ label, value, color }) => (
                      <div key={label} style={{ padding: "0.6rem 0.75rem", background: T.cardBg, borderRadius: "8px", border: `1px solid ${T.border}` }}>
                        <div style={{ fontSize: "0.62rem", color: T.textMuted, marginBottom: "3px" }}>{label}</div>
                        <div style={{ fontSize: "1rem", fontWeight: 600, color }}>{value ? `${symDisplay}${value.toLocaleString()}` : "—"}</div>
                      </div>
                    ))}
                  </div>
                  {salaryData.offeredSalary && salaryData.p25 && (
                    <div style={{ padding: "0.55rem 0.8rem", background: T.cardBg, borderRadius: "8px", border: `1px solid ${T.border}`, fontSize: "0.75rem" }}>
                      Your offer <strong style={{ color: T.textPrimary }}>{symDisplay}{salaryData.offeredSalary.toLocaleString()}</strong> is{" "}
                      <span style={{ color: ["very strong", "strong"].includes(salaryData.negotiationStrength) ? "#10b981" : "#f59e0b" }}>
                        {salaryData.percentileRating} · {salaryData.negotiationStrength} leverage
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId="benchmark" />
        </>
      );

      // ── CALCULATE TAB ─────────────────────────────────────────────────────
      case "calculate": return (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: "1.25rem 1rem" }}>
            <div style={{ maxWidth: OA_CONTENT_MAX_SECONDARY, margin: "0 auto" }}>
              <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.3rem", color: T.textPrimary, marginBottom: "0.3rem" }}>Counter-offer calculator</h2>
              <p style={{ fontSize: "0.82rem", color: T.textSecondary, marginBottom: "1.25rem", lineHeight: 1.6 }}>Enter every component of your offer. Most people only negotiate base and leave equity, signing, and bonus on the table — this shows your full 4-year gain.</p>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem", marginBottom: "0.5rem" }}>
                {[{ key: "base", label: "Base salary *", ph: "e.g. 110000" }, { key: "bonus", label: "Bonus target (%)", ph: "e.g. 10" }, { key: "equity", label: "Total equity ($)", ph: "e.g. 80000" }, { key: "equityYears", label: "Vesting years", ph: "4" }, { key: "signing", label: "Signing bonus", ph: "e.g. 20000" }, { key: "pto", label: "PTO days", ph: "15" }].map(({ key, label, ph }) => (
                  <div key={key}>
                    <div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>{label}</div>
                    <input type="number" value={offer[key]} onChange={(e) => setOffer((p) => ({ ...p, [key]: e.target.value }))} placeholder={ph} style={inputStyle} />
                  </div>
                ))}
              </div>
              <button onClick={calculateCounter} disabled={!offer.base || calcLoading} style={{ ...primaryBtn(offer.base && !calcLoading, "#6d28d9"), marginBottom: "0" }}>
                {calcLoading ? "Calculating..." : "Calculate counter-offer →"}
              </button>

              {counterResult && !calcLoading && (
                <>
                  {!isSignedIn || !canAccess(userPlan, "calculate", proPlusMarketingInternBridge) ? (
                    // Show paywall for non-signed-in or free plan users
                    <PaywallModal />
                  ) : null}
                  <div style={{ marginTop: "1.25rem", borderTop: `1px solid ${T.border}`, paddingTop: "1rem", animation: "fadeIn 0.2s ease" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem", marginBottom: "0.75rem" }}>
                      {[{ title: "Their offer", c: counterResult.current, color: T.textSecondary, border: T.border }, { title: "Your counter", c: counterResult.counter, color: "#a78bfa", border: "#7c3aed" }].map(({ title, c, color, border }) => (
                        <div key={title} style={{ padding: "0.75rem", background: T.cardBg, borderRadius: "8px", border: `1px solid ${border}` }}>
                          <div style={{ fontSize: "0.62rem", color, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>{title}</div>
                          {[["Base", `$${c.base.toLocaleString()}`], ["Bonus/yr", c.annualBonus > 0 ? `$${Math.round(c.annualBonus).toLocaleString()}` : "—"], ["Equity/yr", c.annualEquity > 0 ? `$${Math.round(c.annualEquity).toLocaleString()}` : "—"], ["Signing", c.signing > 0 ? `$${c.signing.toLocaleString()}` : "—"]].map(([l, v]) => (
                            <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.73rem", marginBottom: "3px" }}>
                              <span style={{ color: T.textMuted }}>{l}</span><span style={{ color }}>{v}</span>
                            </div>
                          ))}
                          <div style={{ borderTop: `1px solid ${T.border}`, marginTop: "0.35rem", paddingTop: "0.35rem", display: "flex", justifyContent: "space-between", fontSize: "0.78rem" }}>
                            <span style={{ color: T.textMuted }}>4-year total</span>
                            <span style={{ color, fontWeight: 600 }}>${Math.round(c.total4Year).toLocaleString()}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div style={{ padding: "0.65rem 0.9rem", background: "rgba(109,40,217,0.07)", border: "1px solid #7c3aed", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                      <span style={{ fontSize: "0.75rem", color: "#a78bfa" }}>If you negotiate successfully</span>
                      <span style={{ fontSize: "1.3rem", fontWeight: 600, color: "#a78bfa", fontFamily: "'DM Serif Display', serif" }}>+${Math.round(counterResult.gap.fourYear).toLocaleString()}</span>
                    </div>
                    {counterResult.strategy && (
                      <div style={{ padding: "0.75rem", background: T.cardBg, borderRadius: "8px", border: `1px solid ${T.border}` }}>
                        <div style={{ fontSize: "0.62rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>Your strategy</div>
                        <div style={{ fontSize: "0.76rem", color: T.textSecondary, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{counterResult.strategy}</div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
          <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId="calculate" />
        </>
      );

      // ── PRACTICE TAB ──────────────────────────────────────────────────────
      case "practice": return (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: "1.25rem 1rem" }}>
            <div style={{ maxWidth: OA_CONTENT_MAX_SECONDARY, margin: "0 auto" }}>
              <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.3rem", color: T.textPrimary, marginBottom: "0.3rem" }}>Practice the conversation</h2>
              <p style={{ fontSize: "0.82rem", color: T.textSecondary, marginBottom: "1.25rem", lineHeight: 1.6 }}>The AI plays Alex, your recruiter. Have the real conversation — push back, ask questions, handle objections. After every exchange you get a coach note on what you did well and what to sharpen.</p>
              <div style={{ padding: "1rem", background: T.cardBg, borderRadius: "10px", border: `1px solid ${mode === "roleplay" ? "#7c3aed" : T.border}`, marginBottom: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.65rem" }}>
                  <div style={{ fontSize: "0.8rem", fontWeight: 500, color: T.textPrimary }}>Recruiter role-play</div>
                  {mode === "roleplay" && <span style={{ fontSize: "0.65rem", padding: "2px 7px", background: "rgba(124,58,237,0.12)", color: "#a78bfa", border: "1px solid rgba(124,58,237,0.25)", borderRadius: "8px" }}>Active</span>}
                </div>
                <p style={{ fontSize: "0.78rem", color: T.textSecondary, margin: "0 0 0.75rem", lineHeight: 1.55 }}>When active, the AI plays a realistic recruiter named Alex. Messages are typed in the chat below — you'll see [Coach Note] feedback after each response.</p>
                <button onClick={() => {
                  const next = mode === "roleplay" ? "coach" : "roleplay";
                  setMode(next);
                  setMessages((p) => [...p, { role: "assistant", content: next === "roleplay" ? "**Role-play mode on.** I'm Alex, your recruiter. Which role and company are we discussing? I'll push back the way a real recruiter would." : "**Coach mode restored.** Great practice. What would you like to refine?" }]);
                  // Send role-play recap email when ending the session
                  if (next === "coach" && isSignedIn && user?.emailAddresses?.[0]?.emailAddress) {
                    sendSessionSummaryEmail({
                      userEmail: user.emailAddresses[0].emailAddress,
                      userName: user.firstName || "User",
                      sessionType: "recruiter",
                      scenario: lastRole ? `${lastRole} negotiation role-play` : "Salary negotiation role-play",
                      keyTakeaways: ["Practice makes perfect — review your responses", "Focus on value, not need", "Stay calm under pressure"],
                      commonObjections: ["Budget constraints", "Competing candidates", "Internal equity limits"],
                    }).catch(e => console.error("Role-play email error:", e));
                  }
                }}
                  style={{ padding: "0.45rem 1rem", borderRadius: "8px", border: "none", background: mode === "roleplay" ? "rgba(124,58,237,0.12)" : "#1d4ed8", color: mode === "roleplay" ? "#a78bfa" : "white", fontSize: "0.78rem", cursor: "pointer", fontFamily: "inherit", fontWeight: 500, border: mode === "roleplay" ? "1px solid #7c3aed" : "none" }}>
                  {mode === "roleplay" ? "Stop role-play" : "Start role-play with Alex →"}
                </button>
              </div>
              <div style={{ fontSize: "0.68rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.5rem" }}>Opening lines to practise</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {["Hi Alex, I've reviewed the offer and I'd like to discuss the compensation", "I have a competing offer I wanted to mention", "Is there flexibility on the base salary?", "Can we discuss the equity package?"].map((p) => (
                  <button key={p} onClick={() => { if (mode !== "roleplay") { setMode("roleplay"); } sendMessage(p); setActiveTab("practice"); }}
                    style={{ padding: "0.38rem 0.8rem", borderRadius: "16px", border: `1px solid ${T.border}`, background: "transparent", color: T.textMuted, fontSize: "0.72rem", cursor: "pointer", fontFamily: "inherit" }}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <ChatStrip onSend={(t) => { if (mode !== "roleplay") setMode("roleplay"); sendMessage(t); }} loading={loading} T={T} tabId="practice" />
        </>
      );

      // ── LOG WIN TAB ───────────────────────────────────────────────────────
      case "logwin": return (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: "1.25rem 1rem" }}>
            <div style={{ maxWidth: OA_CONTENT_MAX_SECONDARY, margin: "0 auto" }}>
              <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.3rem", color: T.textPrimary, marginBottom: "0.3rem" }}>Log your win</h2>
              <p style={{ fontSize: "0.82rem", color: T.textSecondary, marginBottom: "1.25rem", lineHeight: 1.6 }}>Record your negotiation result — whether you won big or learned something. It feeds back into your coaching and builds your personal record over time.</p>

              {stats.totalUsers > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem", marginBottom: "1rem" }}>
                  {[{ label: "Total wins", value: stats.totalUsers.toString(), color: "#34d399" }, { label: "Total secured", value: stats.totalGained >= 1000000 ? `$${(stats.totalGained / 1000000).toFixed(1)}M` : `$${(stats.totalGained / 1000).toFixed(0)}K`, color: "#34d399" }, { label: "Avg per win", value: `$${(stats.avgGain / 1000).toFixed(0)}K`, color: "#a78bfa" }].map(({ label, value, color }) => (
                    <div key={label} style={{ padding: "0.6rem 0.75rem", background: T.cardBg, borderRadius: "8px", border: `1px solid ${T.border}`, textAlign: "center" }}>
                      <div style={{ fontSize: "0.62rem", color: T.textMuted, marginBottom: "2px" }}>{label}</div>
                      <div style={{ fontSize: "1rem", fontWeight: 600, color }}>{value}</div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem", marginBottom: "0.4rem" }}>
                <div><div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Job title *</div><input value={newOutcome.role} onChange={(e) => setNewOutcome((p) => ({ ...p, role: e.target.value }))} placeholder="e.g. Product Manager" style={inputStyle} /></div>
                <div><div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Industry</div>
                  <select value={newOutcome.industry} onChange={(e) => setNewOutcome((p) => ({ ...p, industry: e.target.value }))} style={selectStyle}>
                    <option value="">Select industry</option>
                    {["Technology", "Finance", "Healthcare", "Marketing", "Consulting", "Education", "Legal", "Sales", "Engineering", "Design", "Other"].map((i) => <option key={i} value={i}>{i}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "0.4rem", marginBottom: "0.4rem" }}>
                {[{ key: "offeredBase", label: "Offered base" }, { key: "finalBase", label: "Final base *" }, { key: "offeredTotal", label: "Offered total" }, { key: "finalTotal", label: "Final total" }].map(({ key, label }) => (
                  <div key={key}><div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>{label}</div><input type="number" value={newOutcome[key]} onChange={(e) => setNewOutcome((p) => ({ ...p, [key]: e.target.value }))} placeholder="0" style={inputStyle} /></div>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.4rem", marginBottom: "0.75rem" }}>
                <div><div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Key tactic</div>
                  <select value={newOutcome.tactic} onChange={(e) => setNewOutcome((p) => ({ ...p, tactic: e.target.value }))} style={selectStyle}>
                    <option value="">Select tactic</option>
                    {["Competing offer", "Market data / research", "Anchoring high", "Silence / patience", "Bundling (equity + signing)", "Email negotiation", "Walking away", "Other"].map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div><div style={{ fontSize: "0.68rem", color: T.textMuted, marginBottom: "3px" }}>Note</div><input value={newOutcome.note} onChange={(e) => setNewOutcome((p) => ({ ...p, note: e.target.value }))} placeholder="e.g. They matched my competing offer" style={inputStyle} /></div>
              </div>
              {newOutcome.finalBase && newOutcome.offeredBase && (
                <div style={{ padding: "0.45rem 0.75rem", background: "rgba(52,211,153,0.07)", border: "1px solid rgba(52,211,153,0.2)", borderRadius: "7px", marginBottom: "0.6rem", fontSize: "0.75rem", color: "#34d399" }}>
                  You negotiated <strong>+${Math.max(0, parseFloat(newOutcome.finalTotal || newOutcome.finalBase || 0) - parseFloat(newOutcome.offeredTotal || newOutcome.offeredBase || 0)).toLocaleString()}</strong> more
                </div>
              )}
              <button onClick={saveOutcome} disabled={!newOutcome.role || !newOutcome.finalBase || trackerLoading}
                style={primaryBtn(newOutcome.role && newOutcome.finalBase && !trackerLoading, "#059669")}>
                {trackerLoading ? "Saving..." : outcomeSaved ? "Win logged!" : "Log my win →"}
              </button>

              {outcomes.length > 0 && (
                <div style={{ marginTop: "1.25rem", borderTop: `1px solid ${T.border}`, paddingTop: "0.75rem" }}>
                  <div style={{ fontSize: "0.65rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.5rem" }}>Your wins</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                    {outcomes.slice(0, 5).map((o) => (
                      <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.7rem", background: T.cardBg, borderRadius: "7px", border: `1px solid ${T.border}` }}>
                        <div>
                          <span style={{ fontSize: "0.78rem", color: T.textPrimary }}>{o.role}</span>
                          {o.industry && <span style={{ marginLeft: "5px", fontSize: "0.62rem", color: T.textMuted, background: T.border, padding: "1px 5px", borderRadius: "4px" }}>{o.industry}</span>}
                          {o.tactic && <div style={{ fontSize: "0.62rem", color: T.textHint, marginTop: "1px" }}>via {o.tactic}</div>}
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: "0.82rem", fontWeight: 600, color: o.gained > 0 ? "#34d399" : T.textMuted }}>{o.gained > 0 ? `+$${o.gained.toLocaleString()}` : "Better pkg"}</div>
                          <div style={{ fontSize: "0.62rem", color: T.textHint }}>{o.date}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Community wins feed — always shown */}
              <div style={{ marginTop: "1.25rem", borderTop: `1px solid ${T.border}`, paddingTop: "0.75rem" }}>
                <div style={{ fontSize: "0.65rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.5rem" }}>Recent community wins</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                  {[
                    { role: "Senior Product Manager", industry: "Technology", gained: 28000, tactic: "Competing offer", date: "Apr 2026" },
                    { role: "Software Engineer", industry: "Finance", gained: 42000, tactic: "Market data / research", date: "Apr 2026" },
                    { role: "Data Scientist", industry: "Healthcare", gained: 19000, tactic: "Anchoring high", date: "Mar 2026" },
                    { role: "UX Designer", industry: "Consulting", gained: 15000, tactic: "Bundling (equity + signing)", date: "Mar 2026" },
                    { role: "Engineering Manager", industry: "Technology", gained: 65000, tactic: "Competing offer", date: "Mar 2026" },
                  ].map((o, idx) => (
                    <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0.7rem", background: T.cardBg, borderRadius: "7px", border: `1px solid ${T.border}` }}>
                      <div>
                        <span style={{ fontSize: "0.78rem", color: T.textPrimary }}>{o.role}</span>
                        <span style={{ marginLeft: "5px", fontSize: "0.62rem", color: T.textMuted, background: T.border, padding: "1px 5px", borderRadius: "4px" }}>{o.industry}</span>
                        <div style={{ fontSize: "0.62rem", color: T.textHint, marginTop: "1px" }}>via {o.tactic}</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: "0.82rem", fontWeight: 600, color: "#34d399" }}>+${o.gained.toLocaleString()}</div>
                        <div style={{ fontSize: "0.62rem", color: T.textHint }}>{o.date}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId="logwin" />
        </>
      );

      case "templates":
        return (
          <>
            <TemplatesTab T={T} />
            <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId="templates" />
          </>
        );

      case "playbook":
        return (
          <>
            <PlaybookTab T={T} />
            <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId="playbook" />
          </>
        );

      case "alex": {
        const alexContext = [
          jobTitle && `Role: ${jobTitle}`,
          jobLocation && `Location: ${jobLocation}`,
          offer.base && `Offer base: ${offer.base}`,
          offer.equity && `Equity (total): ${offer.equity}`,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden" }}>
              <div
                style={{
                  flex: alexTextCoachVisible ? "0 1 auto" : "1 1 0%",
                  minHeight: 0,
                  maxHeight: alexTextCoachVisible ? "min(50vh, 420px)" : "none",
                  overflowY: "auto",
                  padding: `1rem ${OA_PAGE_PAD_X} 0`,
                }}
              >
                <AlexRoleplayTab T={T} contextualText={alexContext} />
              </div>
              {alexTextCoachVisible && (
                <button
                  type="button"
                  onClick={() => setAlexTextCoachVisible(false)}
                  style={{
                    flex: "0 0 auto",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.35rem",
                    width: "100%",
                    padding: "0.55rem 1rem",
                    margin: 0,
                    border: "none",
                    borderTop: `1px solid ${T.border}`,
                    background: T.cardBg,
                    color: T.textSecondary,
                    fontSize: "0.8rem",
                    fontWeight: 500,
                    fontFamily: "inherit",
                    cursor: "pointer",
                    minHeight: 44,
                    WebkitTapHighlightColor: "transparent",
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: "0.75rem" }}>▼</span>
                  Focus on interview — hide text coach
                </button>
              )}
              {alexTextCoachVisible && (
                <div
                  style={{
                    flex: 1,
                    minHeight: 120,
                    overflowY: "auto",
                    padding: `0.75rem ${OA_PAGE_PAD_X}`,
                    borderTop: `1px solid ${T.border}`,
                    background: T.pageBg,
                  }}
                  aria-label="Text coach replies"
                >
                  <div style={{ fontSize: "0.63rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: "0.5rem" }}>Text coach (this tab)</div>
                  <div style={{ maxWidth: OA_CONTENT_MAX_PRIMARY, margin: "0 auto", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {coachMessageList()}
                  </div>
                </div>
              )}
              {!alexTextCoachVisible && (
                <button
                  type="button"
                  onClick={() => setAlexTextCoachVisible(true)}
                  style={{
                    flex: "0 0 auto",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.35rem",
                    width: "100%",
                    padding: "0.65rem 1rem",
                    paddingBottom: "max(0.65rem, env(safe-area-inset-bottom, 0px))",
                    margin: 0,
                    border: "none",
                    borderTop: `1px solid ${T.border}`,
                    background: T.headerBg,
                    color: "#1d4ed8",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    fontFamily: "inherit",
                    cursor: "pointer",
                    minHeight: 48,
                    WebkitTapHighlightColor: "transparent",
                  }}
                >
                  <span aria-hidden="true" style={{ fontSize: "0.75rem" }}>▲</span>
                  Show text coach
                </button>
              )}
            </div>
            {alexTextCoachVisible && <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId="alex" />}
          </>
        );
      }

      case "history": {
        const proTabMeta = TABS.find((t) => t.id === activeTab);
        return (
          <>
            <div style={{ flex: 1, overflowY: "auto", padding: "2rem 1rem", display: "flex", alignItems: "flex-start", justifyContent: "center" }}>
              <div style={{
                maxWidth: 460,
                width: "100%",
                marginTop: "1.5rem",
                textAlign: "center",
                padding: "2rem 1.5rem",
                borderRadius: "14px",
                border: `1px solid ${T.border}`,
                background: T.cardBg,
                animation: "fadeIn 0.25s ease",
              }}>
                <div style={{ fontSize: "0.68rem", fontWeight: 600, color: "#a78bfa", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.85rem" }}>Coming soon</div>
                <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.35rem", color: T.textPrimary, margin: "0 0 0.5rem" }}>{proTabMeta?.label || activeTab}</h2>
                <p style={{ fontSize: "0.86rem", color: T.textSecondary, lineHeight: 1.65, margin: 0 }}>A timeline of your offers, counters, and wins will appear here.</p>
                <p style={{ fontSize: "0.78rem", color: T.textMuted, lineHeight: 1.55, margin: "1.1rem 0 0" }}>
                  This module is not built yet. Use the coach below for email wording, strategy, and follow-ups in the meantime.
                </p>
              </div>
            </div>
            <ChatStrip onSend={sendMessage} loading={loading} T={T} tabId={activeTab} />
          </>
        );
      }

      case "career_blueprint":
        return (
          <>
            <div style={{ flex: 1, overflowY: "auto", padding: `1.25rem ${OA_PAGE_PAD_X}` }}>
              <div style={{ maxWidth: OA_CONTENT_MAX_PRIMARY, margin: "0 auto" }}>
                <StudentBridgeWorkStyleSnapshot
                  T={T}
                  userPlan={userPlan}
                  userId={user?.id ?? null}
                  isSignedIn={isSignedIn}
                  guestCareerBlueprintCoachExhausted={
                    Boolean(!isSignedIn && guestCareerBlueprintCoachUsed())
                  }
                  onSignIn={() => setAuthModal("signin")}
                  onViewPlans={() => setAuthModal("upgrade")}
                  onDiscussWithCoach={sendCareerBlueprintCoach}
                  onCoachStripAvailabilityChange={setCareerBlueprintCoachStripEnabled}
                />
              </div>
            </div>
            <ChatStrip
              onSend={sendCareerBlueprintCoach}
              loading={loading}
              T={T}
              tabId="career_blueprint"
              stripDisabled={!careerBlueprintCoachStripEnabled}
              stripDisabledHint='Finish all prompts, tap “See results,” then you can use Ask the coach below.'
            />
          </>
        );

      default: return null;
    }
  };

  const headerPlanBadge = (
    <div
      style={{
        fontSize: "0.65rem",
        padding: "2px 8px",
        borderRadius: "8px",
        fontWeight: 600,
        letterSpacing: "0.02em",
        ...(userPlan === "pro"
          ? { background: "linear-gradient(135deg, #7c3aed, #6d28d9)", color: "#fff", border: "1px solid #7c3aed", boxShadow: "0 0 8px rgba(124,58,237,0.35)" }
          : userPlan === "sprint"
            ? { background: "linear-gradient(135deg, #2563eb, #1d4ed8)", color: "#fff", border: "1px solid #2563eb", boxShadow: "0 0 8px rgba(37,99,235,0.35)" }
            : userPlan === "student_plus"
              ? { background: "linear-gradient(135deg, #0d9488, #0f766e)", color: "#fff", border: "1px solid #0d9488", boxShadow: "0 0 8px rgba(13,148,136,0.35)" }
              : { background: T.cardBg, color: T.textMuted, border: `1px solid ${T.border}` }),
      }}
    >
      {PLANS[userPlan]?.label || "Free"}
    </div>
  );

  const headerCommunityWinsPill = stats.totalUsers > 0 ? (
    <div style={{ fontSize: "0.68rem", color: "#34d399", background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.15)", padding: "6px 10px", borderRadius: "10px", textAlign: "center", lineHeight: 1.35 }}>
      {stats.totalUsers} wins · ${(stats.totalGained / 1000).toFixed(0)}K secured
    </div>
  ) : (
    <div style={{ fontSize: "0.68rem", color: "#34d399", background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.15)", padding: "6px 10px", borderRadius: "10px", textAlign: "center", lineHeight: 1.35 }}>
      $169K secured this month
    </div>
  );

  const headerThemeControl = (fullWidth) => (
    <button
      type="button"
      onClick={() => void toggleTheme()}
      style={{
        padding: fullWidth ? "0.45rem 0.75rem" : "0.3rem 0.75rem",
        borderRadius: "16px",
        border: `1px solid ${T.border}`,
        background: "transparent",
        color: T.textMuted,
        fontSize: "0.7rem",
        cursor: "pointer",
        fontFamily: "inherit",
        width: fullWidth ? "100%" : undefined,
        boxSizing: "border-box",
      }}
    >
      {isDark ? "☀ Light" : "☾ Dark"}
    </button>
  );

  const headerRegionControl = (fullWidth) => (
    <label
      style={{
        display: "flex",
        flexDirection: fullWidth ? "column" : "row",
        alignItems: fullWidth ? "stretch" : "center",
        gap: "0.35rem",
        fontSize: "0.68rem",
        color: T.textMuted,
        whiteSpace: fullWidth ? "normal" : "nowrap",
      }}
    >
      <span>Region</span>
      <select
        value={regionId}
        onChange={(e) => requestRegionChange(e.target.value)}
        aria-label="Salary region; switching clears drafts and restarts coach"
        style={{
          padding: "0.35rem 0.5rem",
          borderRadius: "8px",
          border: `1px solid ${T.border}`,
          background: T.surfaceBg,
          color: T.textPrimary,
          fontSize: "0.72rem",
          fontFamily: "inherit",
          cursor: "pointer",
          width: fullWidth ? "100%" : undefined,
          maxWidth: fullWidth ? "none" : "min(140px, 28vw)",
          boxSizing: "border-box",
        }}
      >
        {REGION_OPTIONS.map((o) => (
          <option key={o.id} value={o.id}>{o.pickerLabel}</option>
        ))}
      </select>
    </label>
  );

  const headerHelpControl = (fullWidth) => (
    <button
      type="button"
      onClick={() => {
        setShowOnboarding(true);
        setOnboardingStep(0);
      }}
      style={{
        padding: fullWidth ? "0.45rem 0.75rem" : "0.3rem 0.75rem",
        borderRadius: "16px",
        border: `1px solid ${T.border}`,
        background: "transparent",
        color: T.textMuted,
        fontSize: "0.7rem",
        cursor: "pointer",
        fontFamily: "inherit",
        width: fullWidth ? "100%" : undefined,
        boxSizing: "border-box",
      }}
    >
      ? Help
    </button>
  );

  const headerDropdownPanelStyle = {
    position: "absolute",
    right: 0,
    top: "calc(100% + 6px)",
    minWidth: 240,
    maxWidth: "min(340px, calc(100vw - 20px))",
    padding: "0.35rem 0",
    borderRadius: "12px",
    border: `1px solid ${T.border}`,
    background: T.headerBg,
    boxShadow: "0 12px 40px rgba(0,0,0,0.35)",
    zIndex: 10060,
  };

  const mobileSignedInMenuExtras = (
    <div
      style={{
        padding: "0.5rem 0.85rem",
        borderBottom: `1px solid ${T.border}`,
        display: "flex",
        flexDirection: "column",
        gap: "0.55rem",
        alignItems: "stretch",
      }}
    >
      <div style={{ fontSize: "0.62rem", fontWeight: 600, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.07em" }}>
        Plan & preferences
      </div>
      <div style={{ alignSelf: "flex-start" }}>{headerPlanBadge}</div>
      {headerCommunityWinsPill}
      {headerThemeControl(true)}
      {headerRegionControl(true)}
      {headerHelpControl(true)}
    </div>
  );

  const mobileGuestMenuPanel = (
    <div
      style={{
        padding: "0.5rem 0.85rem",
        display: "flex",
        flexDirection: "column",
        gap: "0.55rem",
        alignItems: "stretch",
      }}
    >
      <div style={{ fontSize: "0.62rem", fontWeight: 600, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.07em" }}>
        Community & settings
      </div>
      {headerCommunityWinsPill}
      {headerThemeControl(true)}
      {headerRegionControl(true)}
      {headerHelpControl(true)}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: T.pageBg, display: "flex", flexDirection: "column", fontFamily: "'DM Sans', system-ui, sans-serif", color: T.textPrimary }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@300;400;500;600&display=swap');
        * { box-sizing: border-box; }
        html { font-size: 16px; }
        @media (min-width: 900px) { html { font-size: 17px; } }
        @media (min-width: 1280px) { html { font-size: 18px; } }
        ::-webkit-scrollbar { width: 3px; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 4px; }
        textarea, input, select { outline: none; }
        textarea { resize: none; }
        @keyframes fadeIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
        @keyframes pulse  { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes slideIn { from{opacity:0;transform:scale(0.96)} to{opacity:1;transform:scale(1)} }
        @keyframes oa-slide-up { from{opacity:0;transform:translateX(-50%) translateY(-10px)} to{opacity:1;transform:translateX(-50%) translateY(0)} }
        *, *::before, *::after { transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease; }
      `}</style>

      <CrispChat />

      {/* Auth modal — shown when user clicks sign-in / sign-up / hits a paywall */}
      <AuthModal mode={authModal} onClose={() => setAuthModal(null)} T={T} />

      {pathwayBarrier ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="oa-pathway-title"
          onClick={() => setPathwayBarrier(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10080,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 420,
              width: "100%",
              background: T.headerBg,
              border: `1px solid ${T.border}`,
              borderRadius: 14,
              padding: "1.35rem 1.25rem",
              boxShadow: "0 24px 48px rgba(0,0,0,0.35)",
            }}
          >
            <h2 id="oa-pathway-title" style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.15rem", color: T.textPrimary, margin: "0 0 0.65rem" }}>
              {pathwayBarrier.title}
            </h2>
            <p style={{ fontSize: "0.84rem", color: T.textSecondary, lineHeight: 1.6, margin: "0 0 1.1rem" }}>
              {pathwayBarrier.body}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setPathwayBarrier(null)}
                style={{
                  padding: "0.45rem 1rem",
                  borderRadius: 10,
                  border: `1px solid ${T.border}`,
                  background: "transparent",
                  color: T.textMuted,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab(pathwayBarrier.suggestTab);
                  setPathwayBarrier(null);
                }}
                style={{
                  padding: "0.45rem 1rem",
                  borderRadius: 10,
                  border: "none",
                  background: "#1d4ed8",
                  color: "white",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Go to {pathwayBarrier.suggestTab === "student" ? BRIDGE_TAB_LABEL : "Share offer"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showUserProfileModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Your profile"
          onClick={(e) => { if (e.target === e.currentTarget) setShowUserProfileModal(false); }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10070,
            background: "rgba(0,0,0,0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
            overflowY: "auto",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "relative",
              width: "100%",
              maxWidth: 920,
              maxHeight: "min(92vh, 880px)",
              overflow: "auto",
              background: T.headerBg,
              border: `1px solid ${T.border}`,
              borderRadius: "14px",
              boxShadow: "0 24px 64px rgba(0,0,0,0.4)",
              paddingTop: "6px",
            }}
          >
            <button
              type="button"
              aria-label="Close profile"
              onClick={() => setShowUserProfileModal(false)}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                zIndex: 2,
                width: 36,
                height: 36,
                borderRadius: "8px",
                border: `1px solid ${T.border}`,
                background: T.cardBg,
                color: T.textMuted,
                fontSize: "1.25rem",
                lineHeight: 1,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              ×
            </button>
            <div style={{ padding: "0.5rem 1rem 1.25rem" }}>
              <UserProfile
                routing="hash"
                appearance={offeradvisorClerkAppearance({
                  rootBox: { width: "100%" },
                  card: { boxShadow: "none", background: "transparent", border: "none" },
                })}
              />
            </div>
          </div>
        </div>
      )}

      {walletModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Wallet and plan"
          onClick={(e) => { if (e.target === e.currentTarget) setWalletModalOpen(false); }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10065,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 400,
              padding: "1.5rem",
              borderRadius: "14px",
              border: `1px solid ${T.border}`,
              background: T.headerBg,
              boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
            }}
          >
            <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.2rem", color: T.textPrimary, marginBottom: "0.75rem" }}>Wallet & plan</h2>
            <p style={{ fontSize: "0.82rem", color: T.textSecondary, lineHeight: 1.65, marginBottom: "0.75rem" }}>
              Your subscription is managed through Stripe. Receipts are emailed to you after purchase.
            </p>
            <div style={{ padding: "0.75rem", borderRadius: "10px", background: T.cardBg, border: `1px solid ${T.border}`, marginBottom: "0.75rem" }}>
              <div style={{ fontSize: "0.68rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.35rem" }}>Current plan</div>
              <div style={{ fontSize: "1rem", fontWeight: 600, color: T.textPrimary }}>{PLANS[userPlan]?.label || userPlan}</div>
              {PLANS[userPlan]?.hint ? (
                <div style={{ fontSize: "0.78rem", color: T.textMuted, marginTop: "0.3rem", lineHeight: 1.45 }}>{PLANS[userPlan].hint}</div>
              ) : null}
              {(userPlan === "sprint" || userPlan === "student_plus") && planExpiresLabel ? (
                <div style={{ fontSize: "0.78rem", color: T.textMuted, marginTop: "0.4rem" }}>
                  Full access until <strong style={{ color: T.textSecondary }}>{planExpiresLabel}</strong>
                </div>
              ) : userPlan === "pro" ? (
                <div style={{ fontSize: "0.78rem", color: T.textMuted, marginTop: "0.4rem" }}>No expiration — ongoing access.</div>
              ) : userPlan === "free" ? (
                <div style={{ fontSize: "0.78rem", color: T.textMuted, marginTop: "0.4rem" }}>Upgrade to unlock every tool.</div>
              ) : (userPlan === "sprint" || userPlan === "student_plus") && !planExpiresLabel ? (
                <div style={{ fontSize: "0.78rem", color: T.textMuted, marginTop: "0.4rem" }}>
                  Time-boxed plan — 30 days from purchase or campus grant (refresh if dates are missing).
                </div>
              ) : null}
              {adminPlan ? (
                <div style={{ fontSize: "0.72rem", color: "#a78bfa", marginTop: "0.5rem" }}>Admin test override active (local only).</div>
              ) : null}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
              {userPlan === "pro" ? (
                <button
                  type="button"
                  disabled
                  style={{
                    padding: "0.6rem 1rem",
                    borderRadius: "10px",
                    border: `1px solid ${T.border}`,
                    background: T.cardBg,
                    color: T.textMuted,
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    cursor: "not-allowed",
                    fontFamily: "inherit",
                  }}
                >
                  Highest plan — no upgrade available
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setWalletModalOpen(false);
                    setAuthModal("upgrade");
                  }}
                  style={{
                    padding: "0.6rem 1rem",
                    borderRadius: "10px",
                    border: "none",
                    background: "#1d4ed8",
                    color: "white",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {userPlan === "free" ? "View plans & upgrade" : "Change plan"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setWalletModalOpen(false)}
                style={{
                  padding: "0.5rem 1rem",
                  borderRadius: "10px",
                  border: `1px solid ${T.border}`,
                  background: "transparent",
                  color: T.textMuted,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingNextId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="oa-region-switch-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) cancelPendingRegionChange();
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10075,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 420,
              padding: "1.35rem",
              borderRadius: "14px",
              border: `1px solid ${T.border}`,
              background: T.headerBg,
              boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
            }}
          >
            <h2 id="oa-region-switch-title" style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.15rem", color: T.textPrimary, marginBottom: "0.65rem" }}>
              Switch region?
            </h2>
            <p style={{ fontSize: "0.84rem", color: T.textSecondary, lineHeight: 1.65, marginBottom: "1rem" }}>
              Switching to <strong style={{ color: T.textPrimary }}>{getPreset(pendingNextId).label}</strong> clears benchmarks, {BRIDGE_TAB_LABEL} offer drafts, career path explorer, calculator inputs, and restarts your coach chat (fresh defaults for location and currency).
            </p>
            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={cancelPendingRegionChange}
                style={{
                  padding: "0.55rem 1rem",
                  borderRadius: "10px",
                  border: `1px solid ${T.border}`,
                  background: "transparent",
                  color: T.textMuted,
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmPendingRegionChange}
                style={{
                  padding: "0.55rem 1rem",
                  borderRadius: "10px",
                  border: "none",
                  background: "#1d4ed8",
                  color: "white",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Stripe checkout success banner */}
      {checkoutSuccess && (
        <div style={{
          position: "fixed",
          top: 16,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 9998,
          background: "#052e16",
          border: "1px solid #16a34a",
          borderRadius: "12px",
          padding: "0.75rem 1.25rem",
          display: "flex",
          alignItems: "center",
          gap: "0.65rem",
          boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
          animation: "oa-slide-up 0.25s ease forwards",
          maxWidth: "calc(100vw - 2rem)",
        }}>
          <span style={{ fontSize: "1.1rem" }}>🎉</span>
          <div>
            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#4ade80" }}>
              {checkoutSuccess === "sprint"
                ? "Offer Sprint"
                : checkoutSuccess === "student_plus"
                  ? "Student Plus"
                  : "Offer in Hand"}{" "}
              unlocked!
            </div>
            <div style={{ fontSize: "0.72rem", color: "#86efac", maxWidth: 320, lineHeight: 1.35 }}>
              {checkoutSuccess === "sprint" || checkoutSuccess === "student_plus"
                ? "Coach, benchmark, calculator, role-play and log win — 30 days from checkout. Upgrade to Pro anytime for Templates, Playbook, History & no expiry."
                : "Core tools plus Templates, Playbook and History — no expiry. Start below."}
            </div>
          </div>
          <button
            onClick={() => setCheckoutSuccess(null)}
            style={{ marginLeft: "0.5rem", background: "transparent", border: "none", color: "#4ade80", fontSize: "1rem", cursor: "pointer", lineHeight: 1, padding: 0 }}
          >×</button>
        </div>
      )}

      {/* Sprint Plan Expiration Countdown */}
      {(isLoaded && isSignedIn
        && (clerkPlan === "sprint" || clerkPlan === "student_plus")
        && !isTimedPlanExpired
        && planWindowExpiresAtIso) && (
        <div style={{
          background: daysLeftOnTimedPlan <= 3 
            ? "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)"
            : "linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)",
          color: "white",
          padding: "0.65rem 1rem",
          textAlign: "center",
          fontSize: "0.8rem",
          fontWeight: 500,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.5rem",
        }}>
          <span>
            {daysLeftOnTimedPlan <= 0
              ? "⏰ Your access ends today"
              : daysLeftOnTimedPlan <= 3
                ? `⏰ Your plan expires in ${daysLeftOnTimedPlan} day${daysLeftOnTimedPlan !== 1 ? "s" : ""}`
                : `✅ ${clerkPlan === "student_plus" ? "Student Plus" : "Sprint"} active — ${daysLeftOnTimedPlan} days remaining`}
          </span>
          {daysLeftOnTimedPlan <= 3 && (
            <button 
              onClick={() => setAuthModal("upgrade")}
              style={{
                background: "rgba(255,255,255,0.2)",
                color: "white",
                border: "1px solid rgba(255,255,255,0.4)",
                padding: "0.3rem 0.75rem",
                borderRadius: "6px",
                cursor: "pointer",
                fontSize: "0.75rem",
                fontWeight: 600,
                fontFamily: "inherit",
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.3)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "rgba(255,255,255,0.2)"}
            >
              Upgrade to Pro →
            </button>
          )}
        </div>
      )}

      {/* Sprint Plan Expired Banner */}
      {isLoaded && isSignedIn && isTimedPlanExpired && (
        <div style={{
          background: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)",
          color: "white",
          padding: "0.75rem 1rem",
          textAlign: "center",
          fontSize: "0.82rem",
          fontWeight: 600,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}>
          <span>
            ⏱️ Your limited-time plan (Sprint or Student Plus) has ended. Upgrade to Pro for lifetime access.
          </span>
          <button 
            onClick={() => setAuthModal("upgrade")}
            style={{
              background: "white",
              color: "#dc2626",
              border: "none",
              padding: "0.4rem 0.9rem",
              borderRadius: "6px",
              cursor: "pointer",
              fontSize: "0.75rem",
              fontWeight: 600,
              fontFamily: "inherit",
            }}
            onMouseEnter={(e) => e.currentTarget.style.opacity = "0.9"}
            onMouseLeave={(e) => e.currentTarget.style.opacity = "1"}
          >
            Upgrade to Pro $49 →
          </button>
        </div>
      )}

      {/* Onboarding modal */}
      {showOnboarding && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem", animation: "fadeIn 0.2s ease" }}>
          <div style={{ background: T.headerBg, border: `1px solid ${T.border}`, borderRadius: "20px", padding: "2rem", maxWidth: 400, width: "100%", animation: "slideIn 0.25s ease" }}>
            <div style={{ display: "flex", justifyContent: "center", gap: "6px", marginBottom: "1.75rem" }}>
              {onboardingSlides.map((_, i) => (
                <div key={i} onClick={() => setOnboardingStep(i)} style={{ width: i === onboardingStep ? 20 : 6, height: 6, borderRadius: "3px", background: i === onboardingStep ? "#3b82f6" : T.border, transition: "all 0.3s", cursor: "pointer" }} />
              ))}
            </div>
            <div style={{ textAlign: "center", marginBottom: "1.75rem" }}>
              <LogoMark size={44} />
              <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: "1.3rem", color: T.textPrimary, margin: "1rem 0 0.65rem" }}>{onboardingSlides[onboardingStep].title}</h2>
              <p style={{ color: T.textSecondary, fontSize: "0.88rem", lineHeight: 1.7, margin: 0 }}>{onboardingSlides[onboardingStep].body}</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
              <button onClick={() => { if (onboardingStep < onboardingSlides.length - 1) setOnboardingStep((s) => s + 1); else dismissOnboarding(); }}
                style={{ padding: "0.7rem", borderRadius: "10px", border: "none", background: "#1d4ed8", color: "white", fontSize: "0.88rem", fontWeight: 500, cursor: "pointer", fontFamily: "inherit" }}>
                {onboardingSlides[onboardingStep].cta}
              </button>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                {onboardingStep > 0 && <button onClick={() => setOnboardingStep((s) => s - 1)} style={{ flex: 1, padding: "0.45rem", borderRadius: "8px", border: `1px solid ${T.border}`, background: "transparent", color: T.textSecondary, fontSize: "0.78rem", cursor: "pointer", fontFamily: "inherit" }}>← Back</button>}
                <button onClick={dismissOnboarding} style={{ flex: 1, padding: "0.45rem", borderRadius: "8px", border: "none", background: "transparent", color: T.textMuted, fontSize: "0.78rem", cursor: "pointer", fontFamily: "inherit" }}>Skip intro</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      {/* ── Admin Test Bar ───────────────────────────────────────────────────── */}
      {showAdminBar && (
        <div style={{ background: "#1e1a2e", borderBottom: "1px solid #4c1d95", padding: "0.35rem 1rem", display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", flexShrink: 0 }}>
          <span style={{ fontSize: "0.65rem", color: "#a78bfa", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>🛠 Admin mode</span>
          <span style={{ fontSize: "0.65rem", color: "#7c3aed" }}>Plan:</span>
          {["free", "sprint", "student_plus", "pro"].map((p) => (
            <button key={p} onClick={() => setTestPlan(p)}
              style={{ padding: "2px 10px", borderRadius: "10px", border: `1px solid ${userPlan === p ? "#7c3aed" : "#4c1d95"}`, background: userPlan === p ? "#7c3aed" : "transparent", color: userPlan === p ? "white" : "#a78bfa", fontSize: "0.65rem", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}>
              {p === "sprint" ? "Sprint" : p === "pro" ? "Pro" : p === "student_plus" ? "Stud+" : "Free"}
            </button>
          ))}
          <button onClick={() => setTestPlan("off")}
            style={{ marginLeft: "auto", padding: "2px 10px", borderRadius: "10px", border: "1px solid #4c1d95", background: "transparent", color: "#64748b", fontSize: "0.65rem", cursor: "pointer", fontFamily: "inherit" }}>
            ✕ Exit admin
          </button>
        </div>
      )}

            <div style={{ padding: `0.7rem ${OA_PAGE_PAD_X}`, borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem 0.75rem", background: T.headerBg, position: "sticky", top: 0, zIndex: 10, flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", minWidth: 0 }}>
          <LogoMark size={30} />
          <div>
            <div style={{ fontFamily: "'DM Sans', sans-serif", fontWeight: 600, fontSize: "0.97rem", color: T.textPrimary, letterSpacing: "-0.01em" }}>
              Offer<span style={{ color: "#2563eb" }}>Advisor</span>
            </div>
            <div style={{ fontSize: "0.6rem", color: T.textMuted, letterSpacing: "0.07em", textTransform: "uppercase" }}>AI Offer Coach</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "0.35rem", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", minWidth: 0 }}>
          {compactHeader && isLoaded && isSignedIn ? (
            <div ref={accountMenuRef} style={{ position: "relative", marginLeft: "auto" }}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                onClick={() => {
                  setHeaderMoreMenuOpen(false);
                  setAccountMenuOpen((o) => !o);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.45rem",
                  padding: "0.3rem 0.5rem 0.3rem 0.3rem",
                  borderRadius: "10px",
                  border: `1px solid ${T.border}`,
                  background: T.cardBg,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  maxWidth: "min(280px, 85vw)",
                }}
              >
                {user?.imageUrl ? (
                  <img alt="" src={user.imageUrl} width={28} height={28} style={{ borderRadius: "8px", flexShrink: 0, objectFit: "cover" }} />
                ) : (
                  <div style={{ width: 28, height: 28, borderRadius: "8px", flexShrink: 0, background: "#334155", color: "#e2e8f0", fontSize: "0.75rem", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {(accountDisplayName[0] || "?").toUpperCase()}
                  </div>
                )}
                <span style={{ fontSize: "0.82rem", fontWeight: 600, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {accountDisplayName}
                </span>
                <span style={{ fontSize: "0.55rem", color: T.textMuted, flexShrink: 0 }}>▼</span>
              </button>
              {accountMenuOpen && (
                <div role="menu" style={headerDropdownPanelStyle}>
                  <div style={{ padding: "0.5rem 0.85rem 0.65rem", borderBottom: `1px solid ${T.border}` }}>
                    <div style={{ fontSize: "0.72rem", fontWeight: 600, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{accountDisplayName}</div>
                    {accountEmail ? (
                      <div style={{ fontSize: "0.68rem", color: T.textMuted, marginTop: "2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{accountEmail}</div>
                    ) : null}
                  </div>
                  {mobileSignedInMenuExtras}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setShowUserProfileModal(true);
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "0.55rem 0.85rem",
                      border: "none",
                      background: "transparent",
                      color: T.textSecondary,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    View / edit profile
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setWalletModalOpen(true);
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "0.55rem 0.85rem",
                      border: "none",
                      background: "transparent",
                      color: T.textSecondary,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    Wallet & plan
                  </button>
                  <div style={{ height: 1, background: T.border, margin: "0.25rem 0" }} />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setAccountMenuOpen(false);
                      await signOut({ redirectUrl: `${window.location.origin}/` });
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      padding: "0.55rem 0.85rem",
                      border: "none",
                      background: "transparent",
                      color: "#f87171",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : compactHeader && isLoaded && !isSignedIn ? (
            <>
              <div ref={headerMoreMenuRef} style={{ position: "relative", flexShrink: 0 }}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={headerMoreMenuOpen}
                  aria-label="Open menu — community wins, theme, region, help"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    setHeaderMoreMenuOpen((o) => !o);
                  }}
                  style={{
                    padding: "0.3rem 0.65rem",
                    borderRadius: "10px",
                    border: `1px solid ${T.border}`,
                    background: T.surfaceBg,
                    color: T.textSecondary,
                    fontSize: "0.72rem",
                    cursor: "pointer",
                    fontFamily: "inherit",
                    fontWeight: 600,
                  }}
                >
                  More ▾
                </button>
                {headerMoreMenuOpen && (
                  <div role="menu" style={headerDropdownPanelStyle}>
                    {mobileGuestMenuPanel}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", gap: "0.3rem", marginLeft: "auto", flexShrink: 0 }}>
                <button onClick={() => setAuthModal("signin")}
                  style={{ padding: "0.3rem 0.75rem", borderRadius: "16px", border: `1px solid ${T.border}`, background: "transparent", color: T.textMuted, fontSize: "0.7rem", cursor: "pointer", fontFamily: "inherit" }}>
                  Sign in
                </button>
                <button onClick={() => setAuthModal("signup")}
                  style={{ padding: "0.3rem 0.75rem", borderRadius: "16px", border: "none", background: "#1d4ed8", color: "white", fontSize: "0.7rem", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}>
                  Sign up free
                </button>
              </div>
            </>
          ) : compactHeader && !isLoaded ? (
            <span style={{ fontSize: "0.68rem", color: T.textMuted, whiteSpace: "nowrap", padding: "0.2rem 0", marginLeft: "auto" }} title="Connecting to Clerk…">
              Session…
            </span>
          ) : (
            <>
              {headerCommunityWinsPill}
              {headerThemeControl(false)}
              {headerRegionControl(false)}
              {headerHelpControl(false)}
              {!isLoaded ? (
                <span style={{ fontSize: "0.68rem", color: T.textMuted, whiteSpace: "nowrap", padding: "0.2rem 0" }} title="Connecting to Clerk…">
                  Session…
                </span>
              ) : isSignedIn ? (
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  {headerPlanBadge}
                  <div ref={accountMenuRef} style={{ position: "relative" }}>
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={accountMenuOpen}
                      onClick={() => {
                        setHeaderMoreMenuOpen(false);
                        setAccountMenuOpen((o) => !o);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.45rem",
                        padding: "0.25rem 0.45rem 0.25rem 0.25rem",
                        borderRadius: "10px",
                        border: `1px solid ${T.border}`,
                        background: T.cardBg,
                        cursor: "pointer",
                        fontFamily: "inherit",
                        maxWidth: "min(200px, 42vw)",
                      }}
                    >
                      {user?.imageUrl ? (
                        <img alt="" src={user.imageUrl} width={28} height={28} style={{ borderRadius: "8px", flexShrink: 0, objectFit: "cover" }} />
                      ) : (
                        <div style={{ width: 28, height: 28, borderRadius: "8px", flexShrink: 0, background: "#334155", color: "#e2e8f0", fontSize: "0.75rem", fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {(accountDisplayName[0] || "?").toUpperCase()}
                        </div>
                      )}
                      <span style={{ fontSize: "0.78rem", fontWeight: 500, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {accountDisplayName}
                      </span>
                      <span style={{ fontSize: "0.55rem", color: T.textMuted, flexShrink: 0 }}>▼</span>
                    </button>
                    {accountMenuOpen && (
                      <div role="menu" style={headerDropdownPanelStyle}>
                        <div style={{ padding: "0.5rem 0.85rem 0.65rem", borderBottom: `1px solid ${T.border}` }}>
                          <div style={{ fontSize: "0.72rem", fontWeight: 600, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{accountDisplayName}</div>
                          {accountEmail ? (
                            <div style={{ fontSize: "0.68rem", color: T.textMuted, marginTop: "2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{accountEmail}</div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setShowUserProfileModal(true);
                          }}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "0.55rem 0.85rem",
                            border: "none",
                            background: "transparent",
                            color: T.textSecondary,
                            fontSize: "0.8rem",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          View / edit profile
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setWalletModalOpen(true);
                          }}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "0.55rem 0.85rem",
                            border: "none",
                            background: "transparent",
                            color: T.textSecondary,
                            fontSize: "0.8rem",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          Wallet & plan
                        </button>
                        <div style={{ height: 1, background: T.border, margin: "0.25rem 0" }} />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                            setAccountMenuOpen(false);
                            await signOut({ redirectUrl: `${window.location.origin}/` });
                          }}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            padding: "0.55rem 0.85rem",
                            border: "none",
                            background: "transparent",
                            color: "#f87171",
                            fontSize: "0.8rem",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          Sign out
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", gap: "0.3rem" }}>
                  <button onClick={() => setAuthModal("signin")}
                    style={{ padding: "0.3rem 0.75rem", borderRadius: "16px", border: `1px solid ${T.border}`, background: "transparent", color: T.textMuted, fontSize: "0.7rem", cursor: "pointer", fontFamily: "inherit" }}>
                    Sign in
                  </button>
                  <button onClick={() => setAuthModal("signup")}
                    style={{ padding: "0.3rem 0.75rem", borderRadius: "16px", border: "none", background: "#1d4ed8", color: "white", fontSize: "0.7rem", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}>
                    Sign up free
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Tab nav */}
      <div style={{ background: T.headerBg, borderBottom: `1px solid ${T.border}`, display: "flex", padding: `0 ${OA_PAGE_PAD_X}`, overflowX: "auto", flexShrink: 0 }}>
        {TABS.map((tab) => {
          const locked = !canAccess(userPlan, tab.id, proPlusMarketingInternBridge);
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id}
              onClick={() => {
                if (locked) {
                  if (isSignedIn && pathwayTabBlocked(userPlan, tab.id, proPlusMarketingInternBridge)) {
                    const suggestTab = userPlan === "student_plus" ? "student" : "coach";
                    const title = suggestTab === "student" ? `${BRIDGE_TAB_LABEL} only` : "Professional tools";
                    const body =
                      userPlan === "student_plus"
                        ? `Student Plus includes ${BRIDGE_TAB_LABEL} only. Upgrade to Sprint or Pro to open professional negotiation tools.`
                        : `Offer Sprint / Pro doesn't include ${BRIDGE_TAB_LABEL} — that's for Student Plus (and Free exploration).`;
                    setPathwayBarrier({ title, body, suggestTab });
                    return;
                  }
                  if (!isSignedIn) setAuthModal("signup");
                  else setAuthModal("upgrade");
                } else {
                  setActiveTab(tab.id);
                }
              }}
              title={
                locked
                  ? pathwayTabBlocked(userPlan, tab.id, proPlusMarketingInternBridge)
                    ? "Not part of your plan path"
                    : `Upgrade to access ${tab.label}`
                  : tab.desc
              }
              style={{ padding: "0.65rem 0.9rem", fontSize: "0.82rem", fontWeight: isActive ? 500 : 400, color: isActive ? "#1d4ed8" : locked ? T.textHint : T.textMuted, border: "none", borderBottom: isActive ? "2px solid #1d4ed8" : "2px solid transparent", background: "transparent", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: "4px", opacity: locked ? 0.6 : 1 }}>
              {tab.label}
              {locked && (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.7 }}>
                  <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab content — fills remaining space */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 0 }}>
        {renderTabContent()}
      </div>
    </div>
  );
}
