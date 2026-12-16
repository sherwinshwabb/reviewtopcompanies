/**
 * Cookie and tracking choices for this site.
 *
 * Two legal models, picked per visitor before they choose anything:
 *
 * - "ask-first" (EEA, UK, Switzerland: GDPR / UK GDPR / FADP + ePrivacy).
 *   Measurement and advertising stay off until the visitor switches them on.
 * - "notice" (US and everywhere else: CCPA/CPRA and the other US state
 *   privacy laws). Measurement and advertising run from the first page view,
 *   the visitor is told so up front, and can opt out at any time, including
 *   of the "sale" or "sharing" of personal information for ads.
 *
 * A Global Privacy Control signal is always treated as a sale/share opt-out,
 * which switches advertising off and keeps it off.
 *
 * The visitor's choice is kept in this browser only (localStorage), with the
 * notice version and a timestamp, so it can be shown as proof of consent.
 * Bump NOTICE_VERSION whenever the categories or vendors change materially:
 * everyone is asked again.
 */

export const NOTICE_VERSION = "tpp-2026-12";
export const CHOICE_KEY = "tpp:privacy-choice";

export type PrivacyModel = "ask-first" | "notice";
export type ChoiceSource = "banner" | "settings" | "page";

export type TrackingChoice = {
  measurement: boolean;
  advertising: boolean;
  doNotSellOrShare: boolean;
};

export type SavedChoice = TrackingChoice & {
  version: string;
  savedAt: string;
  model: PrivacyModel;
  gpc: boolean;
  source: ChoiceSource;
};

/**
 * EEA + UK + Switzerland time zones. Region is inferred from the browser's
 * time zone so pages stay static; anything unreadable falls back to
 * "ask-first" so a detection failure never turns tracking on early.
 */
const ASK_FIRST_ZONES = [
  "Atlantic/Azores",
  "Atlantic/Canary",
  "Atlantic/Faroe",
  "Atlantic/Madeira",
  "Atlantic/Reykjavik",
  "Arctic/Longyearbyen",
];

export function detectModel(): PrivacyModel {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (!zone) return "ask-first";
    if (zone.startsWith("Europe/") || ASK_FIRST_ZONES.includes(zone))
      return "ask-first";
    return "notice";
  } catch {
    return "ask-first";
  }
}

export function detectGpc(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true
  );
}

/** What runs before the visitor has made a choice. */
export function startingChoice(
  model: PrivacyModel,
  gpc: boolean,
): TrackingChoice {
  if (model === "ask-first")
    return { measurement: false, advertising: false, doNotSellOrShare: gpc };
  return { measurement: true, advertising: !gpc, doNotSellOrShare: gpc };
}

export function parseChoice(raw: string | null | undefined): SavedChoice | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedChoice>;
    if (parsed.version !== NOTICE_VERSION || !parsed.savedAt) return null;
    return {
      version: parsed.version,
      savedAt: parsed.savedAt,
      model: parsed.model === "notice" ? "notice" : "ask-first",
      gpc: Boolean(parsed.gpc),
      source: parsed.source ?? "banner",
      measurement: Boolean(parsed.measurement),
      advertising: Boolean(parsed.advertising) && !parsed.doNotSellOrShare,
      doNotSellOrShare: Boolean(parsed.doNotSellOrShare),
    };
  } catch {
    return null;
  }
}

/** Applies the GPC rule on top of any choice. */
export function enforceGpc(choice: TrackingChoice, gpc: boolean): TrackingChoice {
  const doNotSellOrShare = choice.doNotSellOrShare || gpc;
  return {
    measurement: choice.measurement,
    advertising: choice.advertising && !doNotSellOrShare,
    doNotSellOrShare,
  };
}

type GoogleSignal = "granted" | "denied";
export function googleSignals(choice: TrackingChoice): Record<string, GoogleSignal> {
  const m: GoogleSignal = choice.measurement ? "granted" : "denied";
  const a: GoogleSignal = choice.advertising ? "granted" : "denied";
  return {
    analytics_storage: m,
    ad_storage: a,
    ad_user_data: a,
    ad_personalization: a,
    personalization_storage: a,
    functionality_storage: "granted",
    security_storage: "granted",
  };
}

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

/** Tells Google tags and the GTM containers about a new choice. */
export function broadcastChoice(choice: TrackingChoice): void {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  const gtag: Gtag =
    window.gtag ||
    function () {
      // gtag must push the arguments object, not an array.
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  gtag("consent", "update", googleSignals(choice));
  gtag("set", "ads_data_redaction", !choice.advertising);
  window.dataLayer.push({
    event: "tpp_privacy_choice",
    tpp_measurement: choice.measurement,
    tpp_advertising: choice.advertising,
    tpp_do_not_sell_or_share: choice.doNotSellOrShare,
  });
}

/** First-party cookies set by common measurement and ad tags. */
const MEASUREMENT_COOKIES = [/^_ga(_|$)/, /^_gid$/, /^_gat/, /^_clck$/, /^_clsk$/];
const ADVERTISING_COOKIES = [
  /^_gcl_/,
  /^_fbp$/,
  /^_fbc$/,
  /^_uet/,
  /^_ttp$/,
  /^_scid/,
  /^IDE$/,
  /^__kla_id$/,
];

function expire(name: string) {
  const host = location.hostname;
  const bare = host.replace(/^www\./, "");
  const domains = ["", host, `.${host}`, bare, `.${bare}`];
  for (const domain of new Set(domains)) {
    const scope = domain ? `; domain=${domain}` : "";
    document.cookie = `${name}=; Max-Age=0; path=/${scope}; SameSite=Lax`;
  }
}

/** Removes cookies belonging to categories the visitor just switched off. */
export function clearRevoked(choice: TrackingChoice): void {
  if (typeof document === "undefined") return;
  const patterns = [
    ...(choice.measurement ? [] : MEASUREMENT_COOKIES),
    ...(choice.advertising ? [] : ADVERTISING_COOKIES),
  ];
  if (!patterns.length) return;
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name && patterns.some((p) => p.test(name))) expire(name);
  }
}

/**
 * Inline script for <head>. It sets Google Consent Mode defaults from the
 * saved choice (or the regional starting point) before any GTM container
 * loads, so no tag can fire ahead of the visitor's choice. Keep its rules in
 * step with detectModel / startingChoice / enforceGpc above.
 */
export const consentBootstrapScript = `(function(){
var w=window,d=w.dataLayer=w.dataLayer||[];
function g(){d.push(arguments)}
var c=null,gpc=navigator.globalPrivacyControl===true;
try{var r=JSON.parse(localStorage.getItem(${JSON.stringify(CHOICE_KEY)})||"null");
if(r&&r.version===${JSON.stringify(NOTICE_VERSION)}&&r.savedAt)c={m:!!r.measurement,a:!!r.advertising&&!r.doNotSellOrShare};}catch(e){}
if(!c){var z="",ask=true;
try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||""}catch(e){}
if(z)ask=z.indexOf("Europe/")===0||${JSON.stringify(ASK_FIRST_ZONES)}.indexOf(z)>-1;
c=ask?{m:false,a:false}:{m:true,a:true};}
if(gpc)c.a=false;
var m=c.m?"granted":"denied",a=c.a?"granted":"denied";
g("consent","default",{analytics_storage:m,ad_storage:a,ad_user_data:a,ad_personalization:a,personalization_storage:a,functionality_storage:"granted",security_storage:"granted",wait_for_update:500});
g("set","ads_data_redaction",!c.a);
})();`;
