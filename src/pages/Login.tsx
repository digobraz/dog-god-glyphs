import { JOIN_START } from '@/lib/flowMode';
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { DEV_FULL, isFullPackEmail, APP_NEW } from "@/lib/packFlags";
import { AI_LOGO } from "@/components/pack/ainubis/3d/zaklad";
import { useT, useLang } from "@/i18n/LanguageContext";
import { PageTopBar } from "@/components/PageTopBar";
import { FLOW_PALE_CSS } from "@/components/screens/flowPaleSkin";
import { LAPIS, goldFrameCSS } from "@/components/pack/navGoldSkin";
import { PACK_HEAD, PACK_R, PACK_SPACE, PACK_TEXT } from "@/components/pack/packTheme";
import { LAB } from "@/lib/labTheme";
import { IS_APP } from "@/lib/isApp";
import { turnstileToken } from "@/lib/turnstile";
import { AINUBIS } from "@/components/pack/ainubisSkin";
import ainubisEmblem from "@/assets/ainubis-head.webp";
import { BackButton } from "@/components/pack/BackButton";

// ── ŠAT: D-BLOK + LAPIS (Matej 26. 9. 2026: „prihlasovaciu stránku musíme prerobiť
// na brand v dbloku + lapis") ─────────────────────────────────────────────────
// Stavia sa z hotových receptov heroflowu (`FLOW_PALE_CSS`): bledá stena, zlatý
// odliatok `goldFrameCSS()` ako `.hf-block`, biele pole `.hf-field`, lapisové CTA
// `.hf-cta`. Na bledom je hlavná akcia LAPIS (brand lock); zlato = konštrukcia.
// Tu je len to, čo login má navyše: štítok, nadpis karty, oko pri hesle, brána.
/** Priemer výbežku s AINUBISOM (rám 6 + kruh). */
const CREST = 96;

const LOGIN_CSS = `
.lg-col { max-width: 420px; }

/* ── AINUBIS STRÁŽI BRÁNU — VÝBEŽOK D-BLOKU (26. 9. 2026) ──────────────────
   Matej: *„oživme sign in… dajme tam AINUBISOV EMBLÉM do stredu hore"* a po
   prvom kole *„ten emblém sa mi nepáči, že tam je len tak — urob z D-BLOKU taký
   výbežok, nech je to súčasť bloku, a daj AINUBISOVO logo do kruhu"*.
   Výbežok je ten istý odliatok ako karta (\`goldFrameCSS\`, len s kruhovým
   polomerom — tvar vyžiadal Matej) a sedí na hornom leme tak, že ho prekrýva:
   oko ho číta ako hrbolček rámu, nie ako minca položená na karte.
   V ňom AINUBISOV kruh v JEHO šate (\`AINUBIS.faceBg/faceRing\`) — brána patrí
   jemu (bezpečnosť, brand lock), preto žiari tyrkysom, nie lapisom.
   Pohyb = len dýchanie žiary v kruhu; výbežok sa nehýbe, je to rám. */
.lg-card { position: relative; }
.lg-crest {
  position: absolute; left: 50%; top: -${CREST / 2}px; transform: translateX(-50%);
  width: ${CREST}px; height: ${CREST}px; z-index: 2;
  ${goldFrameCSS({ radius: 999 })}
  display: flex; align-items: center; justify-content: center;
}
.lg-face {
  width: 100%; height: 100%; border-radius: 999px; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
  background: ${AINUBIS.faceBg}; box-shadow: ${AINUBIS.faceRing};
  animation: lgGlow 3.2s ease-in-out infinite;
}
.lg-face img { width: 82%; height: 82%; object-fit: contain; margin-top: 6%; display: block; }
.lg-login .lg-card .hf-plate { padding-top: ${CREST / 2 + PACK_SPACE.md}px; }
.lg-login .lg-col { padding-top: ${CREST / 2}px; }
@keyframes lgGlow {
  0%,100% { box-shadow: ${AINUBIS.faceRing}; }
  50% { box-shadow: 0 0 0 1.5px rgba(${AINUBIS.cyanRGB},.7), 0 0 22px rgba(${AINUBIS.cyanRGB},.55); }
}
@media (prefers-reduced-motion: reduce) { .lg-face { animation: none; } }
.lg-ai { color: ${LAB.ink}; }
/* Tyrkys je jeho farba (brand lock), ale na papyruse ho samotný dosvit rozleje
   do pozadia — tenký tmavý obrys pod ním drží tvar písmen. */
.lg-ai > span { color: ${AINUBIS.aiInk}; text-shadow: 0 0 1px rgba(2,28,36,.95), 0 0 1px rgba(2,28,36,.95), ${AINUBIS.aiShadow}; }
.lg-login .hf-plate { gap: ${PACK_SPACE.md}px; text-align: center; }
/* TMAVÝ CHIP AINUBISA (Matej 3. 10. 2026: „Ainubis strážca brány daj do tmavého chipu").
   Hodnoty = AI_GATE_CHIP v ainubisSkin.ts (ten istý chip nesie pozvánka /pack/join). */
.lg-eyebrow {
  margin: 0; align-self: center; display: inline-flex; align-items: center; gap: 6px;
  padding: ${PACK_SPACE.xs}px ${PACK_SPACE.md}px; border-radius: 999px;
  background: ${AINUBIS.surfaceBase}; border: 1px solid ${AINUBIS.ctaEdge};
  font-family: ${PACK_HEAD.label.fontFamily}; font-weight: ${PACK_HEAD.label.fontWeight};
  font-size: ${PACK_HEAD.label.fontSize}px; letter-spacing: ${PACK_HEAD.label.letterSpacing};
  text-transform: uppercase; color: ${AINUBIS.ctaA}; white-space: nowrap;
}
.lg-eyebrow .lg-ai { color: ${AINUBIS.ink}; }
.lg-eyebrow .lg-ai > span { text-shadow: ${AINUBIS.aiShadow}; }
.lg-title {
  margin: 0; font-family: ${PACK_HEAD.card.fontFamily}; font-weight: 700;
  font-size: ${PACK_TEXT.h2}px; letter-spacing: ${PACK_HEAD.card.letterSpacing};
  text-transform: uppercase; line-height: 1.2; color: ${LAB.ink}; text-wrap: balance;
}
.lg-body { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: ${PACK_TEXT.body}px; line-height: 1.5; color: ${LAB.inkSoft}; text-wrap: pretty; }
.lg-stack { display: flex; flex-direction: column; gap: ${PACK_SPACE.sm}px; width: 100%; }
.lg-login form.lg-stack .hf-cta { margin-top: ${PACK_SPACE.xs}px; }
.lg-pw { position: relative; width: 100%; }
.lg-pw .hf-field { padding: 0 40px; }
/* Pole ostáva 16 px (pod 16 iPhone pri ťuknutí priblíži celú stránku); zmenšuje sa
   len placeholder, inak „Nové heslo (min. 8 znakov)" medzi okrajmi pre oko odsekne. */
.lg-pw--long .hf-field::placeholder { font-size: ${PACK_TEXT.label}px; }
.lg-eye {
  position: absolute; right: ${PACK_SPACE.sm}px; top: 50%; transform: translateY(-50%);
  display: flex; padding: ${PACK_SPACE.xs}px; background: none; border: none; cursor: pointer;
  color: ${LAB.goldInk}; opacity: .75;
}
.lg-eye:hover { opacity: 1; }
.lg-links { display: flex; justify-content: center; align-items: center; gap: ${PACK_SPACE.sm}px; flex-wrap: wrap; color: ${LAB.inkMuted}; }
.lg-links .hf-skip, .lg-stack > .hf-skip { font-size: ${PACK_TEXT.label}px; }
.lg-done { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: ${PACK_TEXT.body}px; line-height: 1.5; color: ${LAPIS.edge}; font-weight: 500; }
.lg-err { margin: 0; font-family: 'Space Grotesk', sans-serif; font-size: ${PACK_TEXT.micro}px; letter-spacing: .08em; text-transform: uppercase; color: ${LAB.inkMuted}; word-break: break-word; }
.lg-pulse { display: flex; justify-content: center; padding: ${PACK_SPACE.xs}px 0; }
.lg-pulse span { width: 12px; height: 12px; border-radius: 999px; background: ${LAPIS.edge}; animation: lgPulse 1.2s ease-in-out infinite; }
@keyframes lgPulse { 0%,100% { opacity: .35; transform: scale(.85); } 50% { opacity: 1; transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .lg-pulse span { animation: none; } }
.lg-gate {
  margin: ${PACK_SPACE.md}px 0 0; text-align: center; font-family: 'Space Grotesk', sans-serif;
  font-size: ${PACK_TEXT.label}px; line-height: 1.5; color: ${LAB.inkSoft}; text-wrap: balance;
}
.lg-gate a { white-space: nowrap; color: ${LAPIS.edge}; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
`;

// ── ŠAT PAPYRUS 3D (Matej 15. 11. 2026: „prihlásenie nie je v brande … oprav to") ──
// Len pod `APP_NEW` (selektor `html.papyrus3d` existuje len tam), web LIVE ostáva na D-BLOKU + LAPIS vyššie.
// Karta = papyrus s tmavým obrysom a spodnou perou (`--p3d-card`/`--p3d-pera`), polia `.pk-p3d-input`,
// CTA `.pk-b3--lapis`, vedľajšie akcie `.pk-b3--paper` (namiesto drobných podčiarknutých odkazov),
// brána je VNÚTRI karty, tmavá pilulka AINUBISA je tichý štítok. Zdieľané triedy sa nemenia, len sa používajú.
const P3D_LOGIN_CSS = `
html.papyrus3d .lg-login .hf-block {
  background: var(--p3d-card); border: 2.5px solid var(--p3d-ink); border-radius: ${PACK_R.card}px;
  box-shadow: var(--p3d-pera);
}
html.papyrus3d .lg-login .lg-crest {
  background: var(--p3d-card); border: 2.5px solid var(--p3d-ink); border-radius: 999px;
  box-shadow: var(--p3d-lift);
}
html.papyrus3d .lg-login .lg-face { width: calc(100% - ${PACK_SPACE.md}px); height: calc(100% - ${PACK_SPACE.md}px); }
html.papyrus3d .lg-login .lg-eyebrow {
  background: none; border: none; padding: 0; color: var(--p3d-gold-ink);
}
html.papyrus3d .lg-login .lg-eyebrow .lg-ai { color: var(--p3d-ink); }
html.papyrus3d .lg-login .lg-eyebrow .lg-ai > span { color: inherit; text-shadow: none; }
html.papyrus3d .lg-login .lg-in { width: 100%; text-align: left; outline: none; }
html.papyrus3d .lg-login .lg-in::placeholder { color: ${LAB.inkMuted}; }
html.papyrus3d .lg-login .lg-in:focus { box-shadow: var(--p3d-inset), 0 0 0 3px ${LAPIS.halo}; }
html.papyrus3d .lg-login .lg-pw .lg-in { padding: 0 ${PACK_SPACE.xxxl}px 0 ${PACK_SPACE.lg}px; }
html.papyrus3d .lg-login .lg-pw--long .lg-in::placeholder { font-size: ${PACK_TEXT.label}px; }
html.papyrus3d .lg-login .lg-eye { color: var(--p3d-ink); opacity: .7; right: ${PACK_SPACE.md}px; }
html.papyrus3d .lg-login .lg-b3 { width: 100%; height: 54px; padding: 0 ${PACK_SPACE.lg}px; font-size: ${PACK_TEXT.h2}px; text-align: center; }
html.papyrus3d .lg-login .lg-b3--sm { height: 44px; font-size: ${PACK_TEXT.lead}px; }
html.papyrus3d .lg-login form.lg-stack .lg-b3 { margin-top: 0; }
html.papyrus3d .lg-login .lg-stack { gap: ${PACK_SPACE.md}px; }
html.papyrus3d .lg-login .lg-links { flex-direction: column; align-items: stretch; gap: ${PACK_SPACE.md}px; margin-top: ${PACK_SPACE.xs}px; }
html.papyrus3d .lg-login .hf-alert { font-size: ${PACK_TEXT.body}px; }
html.papyrus3d .lg-login .lg-gate {
  margin: ${PACK_SPACE.xs}px 0 0; padding-top: ${PACK_SPACE.md}px; border-top: 1.5px solid rgba(42,22,8,.22);
  font-size: ${PACK_TEXT.body}px; color: ${LAB.inkSoft};
}
html.papyrus3d .lg-login .lg-gate a { color: ${LAPIS.edge}; }
html.papyrus3d .lg-top { position: relative; }
html.papyrus3d .lg-top .lg-back { left: max(${PACK_SPACE.lg}px, calc(50% - 288px)); top: 17px; z-index: 3; }
@media (min-width: 768px) { html.papyrus3d .lg-top .lg-back { top: 31px; } }
`;

type Status = "verifying" | "success" | "expired" | "invalid" | "network" | "missing" | "recovery";

// Token types Supabase may hand us in ?type=. `signup` is what a brand-new buyer
// gets (their auth user is created by the purchase), so it must be honoured or
// their very first login link dies.
type OtpType = "magiclink" | "email" | "recovery" | "signup" | "invite" | "email_change";
const OTP_TYPES: OtpType[] = ["magiclink", "email", "recovery", "signup", "invite", "email_change"];

const isExpired = (msg: string) =>
  /expired|otp_expired|invalid_token|token has expired/i.test(msg);

// ── APPKA (20. 10. 2026) ── v natívnej appke má vstup vlastný tok (brána → číslo psa → kód),
// `components/app/AppEntry.tsx`. Na webe ho ukáže `/login?app=1` (náhľad). Návrat z odkazu
// v maili (token v adrese) ide vždy cez webový login nižšie — ten vie session dokončiť.
const AUTH_RETURN = /[?&#](token_hash|token|access_token|type)=/;
const AppEntry = lazy(() => import("@/components/app/AppEntry"));

export default function Login() {
  const [params] = useSearchParams();
  const appMode = (IS_APP || params.get("app") === "1") && !AUTH_RETURN.test(window.location.search + window.location.hash);
  if (appMode) return <Suspense fallback={null}><AppEntry /></Suspense>;
  return <WebLogin />;
}

function WebLogin() {
  const t = useT();
  const { lang } = useLang();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("verifying");
  const [errorDetail, setErrorDetail] = useState<string>("");
  const [resending, setResending] = useState(false);
  const [resendSent, setResendSent] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [emailSending, setEmailSending] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  // password login
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordSending, setPasswordSending] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);

  // forgot password
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  // recovery (password reset)
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [recoverySending, setRecoverySending] = useState(false);
  const [recoverySuccess, setRecoverySuccess] = useState(false);
  // Chyba pri obnove hesla (zabudnuté aj nové heslo) — do 22. 12. 2026 obe cesty zlyhávali POTICHU.
  const [resetError, setResetError] = useState("");
  const tx = (key: string, fallback: string) => { const v = t(key); return v === key ? fallback : v; };
  const rateMsg = () => tx('login.rateLimit', 'Too many attempts. Wait a few minutes and try again.');
  /** Sieť (status 0 / retryable fetch) alebo limit (429)? Iné chyby nie sú pre obrazovku — viď `handleForgotPassword`. */
  const netOrRate = (error: unknown): string | null => {
    const e = error as { status?: number; name?: string; code?: string } | null;
    if (!e) return null;
    if (e.status === 429 || (typeof e.code === 'string' && e.code.includes('rate_limit'))) return rateMsg();
    if (!e.status || e.name === 'AuthRetryableFetchError') return t("login.password.networkError");
    return null;
  };

  // Supabase magic link callbacks may arrive in two shapes:
  //   1) Hash fragment: #access_token=...&refresh_token=...&type=magiclink
  //      → handled automatically by supabase-js detectSessionInUrl.
  //   2) Query string : ?token_hash=...&type=magiclink (PKCE / verify flow)
  //      → must be exchanged manually via verifyOtp.
  // We also accept ?token=... as a fallback alias used by older callers.
  useEffect(() => {
    let cancelled = false;
    const dogId = params.get("dogId") ?? "";
    // Email "Open My Profile" passes ?next=/pack/profile so first login lands on
    // the profile (set-password) screen. PackLayout deep-links use ?return=<path>.
    // Guard to in-app /pack paths only — never allow open redirects to external URLs.
    const nextParam = params.get("next") ?? params.get("return");
    // `/app` pribudlo 11. 11. 2026 — vstupné na webe posiela neprihláseného sem a po prihlásení späť k hodnostiam.
    const safeNext = nextParam && (nextParam.startsWith("/pack") || nextParam.startsWith("/app")) ? nextParam : null;
    const targetAfter = safeNext ?? (dogId ? `/pack/dogs/${dogId}` : "/pack");

    // Listen for supabase auto-processing #access_token from hash fragment.
    // supabase-js processes the hash asynchronously after createClient(),
    // so getSession() may return null even with a valid token in the URL.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === "PASSWORD_RECOVERY") {
        setStatus("recovery");
        return;
      }
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && session) {
        setStatus("success");
        // Founder výnimka (packFlags.ts): `DEV_FULL` sa vyhodnocuje raz pri načítaní modulu.
        // Pri ČERSTVOM prihlásení bola session vtedy ešte prázdna, takže SPA navigate by
        // pustil foundera do trimmed packu (bez mapy, správ a avatara) až do ručného F5.
        // Tvrdý redirect vyhodnotí moduly znova. Týka sa VÝHRADNE účtov z allowlistu —
        // pre ostatných členov ostáva login flow nezmenený.
        if (!DEV_FULL && isFullPackEmail(session.user?.email)) {
          window.location.replace(targetAfter);
          return;
        }
        navigate(targetAfter, { replace: true });
      }
    });

    // Fallback: if supabase never fires SIGNED_IN (e.g. hash token expired), don't hang forever.
    // Only override if still "verifying" — never clobber a definitive state.
    const timeout = setTimeout(() => {
      if (!cancelled) setStatus(prev => prev === "verifying" ? "expired" : prev);
    }, 7000);

    async function verify() {
      try {
        // Fast path: session already exists (e.g. page re-visit).
        const { data: sessionData } = await supabase.auth.getSession();
        if (!cancelled && sessionData?.session) {
          setStatus("success");
          navigate(targetAfter, { replace: true });
          return;
        }

        const tokenHash = params.get("token_hash") ?? params.get("token") ?? "";
        // A first-time buyer's link is a `signup` confirmation, not a magiclink —
        // GoTrue picks the type, and verifyOtp rejects the token if we guess wrong
        // ("Email link is invalid or has expired"). Accept every type the sender
        // may legitimately issue instead of narrowing to magiclink.
        const rawType = params.get("type") ?? "magiclink";
        const typeParam = (OTP_TYPES.includes(rawType as OtpType) ? rawType : "magiclink") as OtpType;
        const hasHashToken = window.location.hash.includes("access_token=");
        const hasHashError = window.location.hash.includes("error=");

        // Recovery link: ?type=recovery — show set-new-password form.
        if (typeParam === "recovery" && !tokenHash && !hasHashToken) {
          if (!cancelled) setStatus("recovery");
          return;
        }

        if (!tokenHash && !hasHashToken) {
          if (hasHashError) {
            // Supabase redirected with error (expired / already-used OTP)
            const hashParams = new URLSearchParams(window.location.hash.slice(1));
            const errorDesc = hashParams.get("error_description") ?? hashParams.get("error") ?? "";
            if (!cancelled) {
              setErrorDetail(errorDesc);
              setStatus(isExpired(errorDesc) ? "expired" : "invalid");
            }
          } else {
            if (!cancelled) setStatus("missing");
          }
          return;
        }

        if (!tokenHash) {
          // Hash token present — supabase-js is processing it, onAuthStateChange will fire.
          return;
        }

        // PKCE / verify flow: token_hash in query params.
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: typeParam,
        });

        if (cancelled) return;

        if (error) {
          setErrorDetail(error.message);
          setStatus(isExpired(error.message) ? "expired" : "invalid");
          return;
        }
        // onAuthStateChange fires SIGNED_IN → handles redirect.
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setErrorDetail(message);
        setStatus("network");
      }
    }

    verify();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [params, navigate]);

  // Supabase pri neznámej adrese NEPOŠLE NIČ a `resetPasswordForEmail` naschvál
  // vráti úspech. Človek teda čaká na mail, ktorý nikdy nepríde, a nedozvie sa
  // prečo. `auth-no-account` ten mail pošle — a len vtedy, keď účet naozaj nie je;
  // keď je, ticho skončí a mail posiela GoTrue.
  //
  // ⚠️ Volá sa SÚBEŽNE s pôvodným volaním, nie namiesto neho, a jej výsledok sa
  //    zámerne zahadzuje: obrazovka nesmie prezradiť, či adresa účet má.
  //    Rozlíšenie by z prihlasovacieho poľa spravilo enumerátor členov svorky.
  function oznamZiadneKonto(email: string) {
    void supabase.functions
      .invoke("auth-no-account", { body: { email, lang: lang === "sk" || lang === "cs" ? lang : "en" } })
      .catch(() => {});
  }

  async function handleResend() {
    const dogId = params.get("dogId") ?? "";
    if (!dogId) {
      navigate("/", { replace: true });
      return;
    }
    setResending(true);
    try {
      const { error } = await supabase.functions.invoke("resend-magic-link", {
        body: { dogId },
      });
      if (error) {
        setErrorDetail(error.message ?? "Failed to resend");
      } else {
        setResendSent(true);
      }
    } catch (err) {
      setErrorDetail(err instanceof Error ? err.message : String(err));
    } finally {
      setResending(false);
    }
  }

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    const email = emailInput.trim();
    if (!email || !passwordInput) return;
    setPasswordError("");
    setPasswordSending(true);
    try {
      // captchaToken: keď v Supabase Auth zapneme captchu (Turnstile), bez neho by prihlásenie padlo. Bez kľúča undefined.
      const captchaToken = (await turnstileToken("login_password")) ?? undefined;
      const { error } = await supabase.auth.signInWithPassword({ email, password: passwordInput, options: { captchaToken } });
      if (error) {
        setPasswordError(
          error.message?.toLowerCase().includes("network")
            ? t("login.password.networkError")
            : t("login.password.error")
        );
      }
      // onAuthStateChange handles SIGNED_IN → navigate
    } catch {
      setPasswordError(t("login.password.networkError"));
    } finally {
      setPasswordSending(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    const email = forgotEmail.trim();
    if (!email) return;
    setForgotSending(true);
    setResetError("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login?type=recovery`,
        captchaToken: (await turnstileToken("login_reset")) ?? undefined,
      });
      // Zobrazí sa LEN sieť a limit. Akákoľvek iná chyba vyzerá ako úspech — obrazovka nesmie
      // prezradiť, či adresu poznáme (to isté pravidlo ako pri odkaze na prihlásenie nižšie).
      const msg = netOrRate(error);
      if (msg) { setResetError(msg); return; }
      oznamZiadneKonto(email);
      setForgotSent(true);
    } catch {
      setResetError(t("login.password.networkError"));
    } finally {
      setForgotSending(false);
    }
  }

  async function handleRecoverySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (recoveryPassword.length < 8) return;
    setRecoverySending(true);
    setResetError("");
    try {
      const { error } = await supabase.auth.updateUser({ password: recoveryPassword });
      if (!error) {
        setRecoverySuccess(true);
        setTimeout(() => navigate("/pack", { replace: true }), 1500);
      } else {
        // Tu už človek prihlásený JE (odkaz z mailu), takže dôvod smie vidieť (slabé heslo, vypršaný odkaz).
        setResetError(netOrRate(error) ?? error.message ?? tx('login.recovery.failed', 'The password could not be saved. Try again.'));
      }
    } catch {
      setResetError(t("login.password.networkError"));
    } finally {
      setRecoverySending(false);
    }
  }

  const copy = {
    title: t(`login.${status}.title`),
    body: t(`login.${status}.body`),
  };
  const dogIdPresent = !!params.get("dogId");
  const forgotView = status === "missing" && !dogIdPresent && showForgot;
  const showResend =
    status === "expired" ||
    status === "invalid" ||
    status === "network" ||
    (status === "missing" && dogIdPresent);

  const eye = (shown: boolean) => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
      {!shown && <line x1="3" y1="3" x2="21" y2="21" />}
    </svg>
  );

  // Šat Papyrus 3D (len `APP_NEW`): polia, hlavné a vedľajšie tlačidlá. Web ostáva na `hf-*`.
  const fieldCls = APP_NEW ? "pk-p3d-input lg-in" : "hf-field";
  const ctaCls = APP_NEW ? "pk-b3 pk-b3--lapis lg-b3" : "hf-cta";
  const linkCls = APP_NEW ? "pk-b3 pk-b3--paper lg-b3 lg-b3--sm" : "hf-skip";
  const gate = status === "missing" && !dogIdPresent && !IS_APP && (
    <p className="lg-gate">
      {t('login.gate.line')}{' '}
      <Link to={JOIN_START}>{t('login.gate.cta')}</Link>
    </p>
  );

  return (
    <div className="hf-pale lg-login flex flex-col h-[100dvh] overflow-hidden">
      <style>{FLOW_PALE_CSS}{LOGIN_CSS}{APP_NEW ? P3D_LOGIN_CSS : ""}</style>

      {APP_NEW ? (
        /* Hlavička ako v /pack: logo v strede, kruhová šípka `BackButton` vľavo. */
        <div className="hf-topbar lg-top flex-shrink-0">
          <PageTopBar />
          <BackButton tone="pale" className="lg-back" style={{ position: 'absolute' }} onClick={() => navigate("/")} label={t('login.homeAria')} />
        </div>
      ) : (
        <div className="hf-topbar flex-shrink-0">
          <PageTopBar brandBack onBack={() => navigate("/")} backAriaLabel={t('login.homeAria')} />
        </div>
      )}

      <div className="hf-stage">
        <div className="w-full lg-col flex flex-col items-center">
          <article className="hf-block lg-card" style={{ marginTop: 0 }} aria-live="polite">
            <div className="lg-crest" aria-hidden="true">
              <div className="lg-face"><img src={APP_NEW ? AI_LOGO : ainubisEmblem} alt="" /></div>
            </div>
            <div className="hf-plate">
              {/* Meno strážcu má tvar: `AI` v jeho tyrkyse, v markupe, nie v preklade. */}
              <p className="lg-eyebrow"><span className="lg-ai"><span>AI</span>NUBIS</span> · {t('login.eyebrow')}</p>
              {/* Zabudnuté heslo je podstav `missing` — bez prepnutia nadpisu by karta
                  hovorila PRIHLÁSENIE nad formulárom na reset. */}
              {forgotView ? (
                <>
                  <h1 className="lg-title">{t('login.forgot.title')}</h1>
                  <p className="lg-body">{t('login.forgot.prompt')}</p>
                </>
              ) : (
                <>
                  <h1 className="lg-title">{copy.title}</h1>
                  <p className="lg-body">{copy.body}</p>
                  {/* Po žiadosti o zmazanie účtu (AccountDeletion.tsx, 13. 10. 2026) — dátum a cesta späť. */}
                  {params.get('deleted') === '1' && (
                    <p className="lg-done">{t('login.deleted').replace('{date}', (() => { try { return sessionStorage.getItem('dogypt-deleted-on') ?? ''; } catch { return ''; } })())}</p>
                  )}
                </>
              )}

              {status === "verifying" && (
                <div className="lg-pulse" aria-hidden="true"><span /></div>
              )}

              {status === "missing" && !dogIdPresent && (
                showForgot ? (
                  /* ── Zabudnuté heslo ── */
                  <div className="lg-stack">
                    {forgotSent ? (
                      <p className="lg-done">{t('login.forgot.sent')}</p>
                    ) : (
                      <form onSubmit={handleForgotPassword} className="lg-stack">
                        <input
                          type="email"
                          value={forgotEmail}
                          onChange={e => setForgotEmail(e.target.value)}
                          placeholder={t('login.forgot.placeholder')}
                          required
                          autoComplete="email"
                          className={fieldCls}
                        />
                        {resetError && <p className="hf-alert" role="alert">{resetError}</p>}
                        <button type="submit" disabled={forgotSending} className={ctaCls}>
                          {forgotSending ? t('login.forgot.submitting') : t('login.forgot.submit')}
                        </button>
                      </form>
                    )}
                    <button type="button" onClick={() => setShowForgot(false)} className={linkCls}>
                      {t('login.forgot.back')}
                    </button>
                  </div>
                ) : emailSent ? (
                  <p className="lg-done">{t('login.magicLink.sent')}</p>
                ) : (
                  /* ── Hlavné: e-mail + heslo ── */
                  <form onSubmit={handlePasswordLogin} className="lg-stack">
                    <input
                      id="login-email"
                      type="email"
                      value={emailInput}
                      onChange={e => { setEmailInput(e.target.value); setPasswordError(""); }}
                      placeholder={t('login.magicLink.placeholder')}
                      required
                      autoComplete="email"
                      className={fieldCls}
                    />
                    <div className="lg-pw">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={passwordInput}
                        onChange={e => { setPasswordInput(e.target.value); setPasswordError(""); }}
                        placeholder={t('login.password.placeholder')}
                        required
                        autoComplete="current-password"
                        className={fieldCls}
                      />
                      <button
                        type="button"
                        className="lg-eye"
                        onClick={() => setShowPassword(v => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {eye(showPassword)}
                      </button>
                    </div>
                    {passwordError && <p className="hf-alert">{passwordError}</p>}
                    <button type="submit" disabled={passwordSending} className={ctaCls}>
                      {passwordSending ? t('login.password.submitting') : t('login.password.submit')}
                    </button>

                    <div className="lg-links">
                      <button type="button" onClick={() => setShowForgot(true)} className={linkCls}>
                        {t('login.password.forgotPassword')}
                      </button>
                      {!APP_NEW && <span aria-hidden>·</span>}
                      <button
                        type="button"
                        className={linkCls}
                        onClick={() => {
                          // ⚠️ Prázdne pole NESMIE skončiť tichým `return`. Presne to sa stalo
                          //    Matejovi 15. 9. 2026 na ostrom /login: klikol a nestalo sa NIČ —
                          //    žiadna hláška, žiadne zvýraznenie. Tlačidlo, ktoré mlčí, je pre
                          //    človeka rozbité tlačidlo, aj keď kód „funguje správne".
                          if (!emailInput.trim()) {
                            setPasswordError(t('login.magicLink.needEmail'));
                            document.getElementById('login-email')?.focus();
                            return;
                          }
                          setEmailSending(true);
                          setPasswordError("");
                          // `shouldCreateUser: false` (Matej 2026-08-20: „nepustit dnu") — bez
                          // neho Supabase pri neznamom e-maile UCET VYTVORI, takze sa do /pack
                          // dostal ktokolvek: route je len auth-gated, kupu heroglyfu nekontroluje.
                          // Platiacich to nerozbije — ucet im zaklada uz `stripe-webhook`
                          // (`generateLink`), pripadne `set-pack-password`. Prvy login teda vzdy
                          // trafi existujuceho pouzivatela.
                          turnstileToken("login_otp").then((captchaToken) => supabase.auth.signInWithOtp({
                            email: emailInput.trim(),
                            options: {
                              emailRedirectTo: `${window.location.origin}/login`,
                              shouldCreateUser: false,
                              captchaToken: captchaToken ?? undefined,
                            },
                          })).then(({ error }) => {
                            // ⚠️ Chyba tu znamená „takú adresu nepoznáme" — a presne to
                            //    sa NESMIE zobraziť. Do 16. 9. 2026 tu stálo
                            //    `t('login.magicLink.noAccount')`, čím prihlasovacie pole
                            //    komukoľvek prezradilo, kto vo svorke je. Obrazovka teraz
                            //    hovorí v oboch prípadoch to isté; pravdu povie len mail,
                            //    ktorý pristane v tej schránke.
                            // Sieť a limit sa povedať SMÚ — o adrese nehovoria nič.
                            const msg = netOrRate(error);
                            if (msg) { setPasswordError(msg); return; }
                            if (error) oznamZiadneKonto(emailInput.trim());
                            setEmailSent(true);
                          }).catch(() => setPasswordError(t("login.password.networkError")))
                            .finally(() => setEmailSending(false));
                        }}
                      >
                        {emailSending ? t('login.magicLink.submitting') : t('login.password.magicLinkAlt')}
                      </button>
                    </div>
                  </form>
                )
              )}

              {status === "recovery" && (
                recoverySuccess ? (
                  <p className="lg-done">{t('login.recovery.success')}</p>
                ) : (
                  <form onSubmit={handleRecoverySubmit} className="lg-stack">
                    <div className="lg-pw lg-pw--long">
                      <input
                        type={showRecoveryPassword ? "text" : "password"}
                        value={recoveryPassword}
                        onChange={e => setRecoveryPassword(e.target.value)}
                        placeholder={t('login.recovery.newPasswordPlaceholder')}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        className={fieldCls}
                      />
                      <button
                        type="button"
                        className="lg-eye"
                        onClick={() => setShowRecoveryPassword(v => !v)}
                        aria-label={showRecoveryPassword ? "Hide password" : "Show password"}
                      >
                        {eye(showRecoveryPassword)}
                      </button>
                    </div>
                    {resetError && <p className="hf-alert" role="alert">{resetError}</p>}
                    <button type="submit" disabled={recoverySending || recoveryPassword.length < 8} className={ctaCls}>
                      {recoverySending ? t('login.recovery.submitting') : t('login.recovery.submit')}
                    </button>
                  </form>
                )
              )}

              {showResend && (
                <div className="lg-stack">
                  <button type="button" onClick={handleResend} disabled={resending || resendSent} className={ctaCls}>
                    {resendSent ? t('login.resend.sent') : resending ? t('login.resend.sending') : t('login.resend.idle')}
                  </button>
                  <Link to="/" className={linkCls}>{t('login.backHome')}</Link>
                </div>
              )}

              {errorDetail && status !== "verifying" && status !== "success" && (
                <p className="lg-err">{errorDetail}</p>
              )}

              {APP_NEW && gate}
            </div>
          </article>

          {/* Brána pre každého, kto sem príde bez heroglyfu (26. 9. 2026). Rovnaká
              pre všetkých — obrazovka nesmie prezradiť, či adresa u nás je; DOGS
              dostanú rozdiel mailom (`auth-no-account`, karta `no-account-dogs`). */}
          {/* Appka: nákup len na webe (Apple 3.1.1), odkaz na heroflow sa v nej neukazuje. */}
          {!APP_NEW && gate}
        </div>
      </div>
    </div>
  );
}
