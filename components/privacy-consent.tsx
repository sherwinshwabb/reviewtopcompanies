"use client";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useBrowserValue,
  useGlobalPrivacyControl,
  useHydrated,
} from "@/lib/browser-store";
import {
  CHOICE_KEY,
  NOTICE_VERSION,
  broadcastChoice,
  clearRevoked,
  detectModel,
  enforceGpc,
  parseChoice,
  startingChoice,
  type ChoiceSource,
  type PrivacyModel,
  type SavedChoice,
  type TrackingChoice,
} from "@/lib/privacy-consent";
import { siteName } from "@/lib/site";
import styles from "./privacy-consent.module.css";

type PrivacyContext = {
  ready: boolean;
  model: PrivacyModel;
  gpc: boolean;
  saved: SavedChoice | null;
  current: TrackingChoice;
  save: (choice: TrackingChoice, source: ChoiceSource) => void;
  openSettings: () => void;
};

const Ctx = createContext<PrivacyContext | null>(null);

export function usePrivacyChoices() {
  const ctx = useContext(Ctx);
  if (!ctx)
    throw new Error("usePrivacyChoices needs a <PrivacyConsentProvider>");
  return ctx;
}

export function PrivacyConsentProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const ready = useHydrated();
  const gpc = useGlobalPrivacyControl();
  const [raw, setRaw] = useBrowserValue(CHOICE_KEY, "");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const saved = useMemo(() => parseChoice(raw), [raw]);
  const model: PrivacyModel = ready ? detectModel() : "ask-first";
  const current = useMemo(
    () => enforceGpc(saved ?? startingChoice(model, gpc), gpc),
    [saved, model, gpc],
  );

  const save = useCallback(
    (choice: TrackingChoice, source: ChoiceSource) => {
      const next = enforceGpc(choice, gpc);
      const record: SavedChoice = {
        ...next,
        version: NOTICE_VERSION,
        savedAt: new Date().toISOString(),
        model,
        gpc,
        source,
      };
      setRaw(JSON.stringify(record));
      clearRevoked(next);
      broadcastChoice(next);
    },
    [gpc, model, setRaw],
  );

  const openSettings = useCallback(() => setSettingsOpen(true), []);

  const value: PrivacyContext = {
    ready,
    model,
    gpc,
    saved,
    current,
    save,
    openSettings,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {ready && !saved && !settingsOpen && <CookieNotice />}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </Ctx.Provider>
  );
}

function CookieNotice() {
  const { model, gpc, current, save, openSettings } = usePrivacyChoices();
  const askFirst = model === "ask-first";

  return (
    <section
      className={styles.notice}
      role="region"
      aria-labelledby="tpp-notice-title"
    >
      <div className={styles.noticeInner}>
        <div className={styles.noticeText}>
          <h2 id="tpp-notice-title" className={styles.noticeTitle}>
            {askFirst ? "Cookies, your call." : "How this site uses cookies"}
          </h2>
          {askFirst ? (
            <p>
              {siteName} needs a few essential cookies to work, like the one
              that remembers your comparison shortlist. With your permission we
              would also use measurement cookies to learn which pages help
              readers, and advertising cookies so our ad partners can tell when
              an ad brought someone here. Nothing optional runs until you say
              yes.{" "}
              <Link href="/privacy">How we handle data</Link>
            </p>
          ) : (
            <p>
              We and our advertising partners use cookies, pixels, and similar
              tools here to count visits and to show and measure ads. Some US
              state laws call that &ldquo;selling&rdquo; or
              &ldquo;sharing&rdquo; personal information. You can opt out now,
              or later from <em>Your Privacy Choices</em> at the bottom of any
              page. <Link href="/privacy">Privacy notice</Link>
            </p>
          )}
          {gpc && (
            <p className={styles.signal}>
              Your browser sent a Global Privacy Control signal, so advertising
              cookies are already switched off.
            </p>
          )}
        </div>
        <div className={styles.noticeActions}>
          {askFirst ? (
            <>
              <button
                type="button"
                className={styles.primary}
                onClick={() =>
                  save(
                    {
                      measurement: true,
                      advertising: true,
                      doNotSellOrShare: false,
                    },
                    "banner",
                  )
                }
              >
                Allow all
              </button>
              <button
                type="button"
                className={styles.primary}
                onClick={() =>
                  save(
                    {
                      measurement: false,
                      advertising: false,
                      doNotSellOrShare: gpc,
                    },
                    "banner",
                  )
                }
              >
                Essential only
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={styles.primary}
                onClick={() => save(current, "banner")}
              >
                OK
              </button>
              <button
                type="button"
                className={styles.secondary}
                disabled={current.doNotSellOrShare}
                onClick={() =>
                  save(
                    { ...current, advertising: false, doNotSellOrShare: true },
                    "banner",
                  )
                }
              >
                Do Not Sell or Share My Personal Information
              </button>
            </>
          )}
          <button
            type="button"
            className={styles.textAction}
            onClick={openSettings}
          >
            Choose cookies
          </button>
        </div>
      </div>
    </section>
  );
}

function SettingsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.drawer}
      aria-labelledby="tpp-drawer-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className={styles.drawerBody}>
          <header className={styles.drawerHead}>
            <div>
              <span className={styles.eyebrow}>{siteName}</span>
              <h2 id="tpp-drawer-title">Cookie settings</h2>
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={onClose}
              aria-label="Close cookie settings"
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
                <path
                  d="M5 5l10 10M15 5L5 15"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </header>
          <PrivacyChoicesForm source="settings" onDone={onClose} />
        </div>
      )}
    </dialog>
  );
}

function Switch({
  on,
  disabled,
  label,
  onToggle,
}: {
  on: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={styles.switch}
    >
      <span data-active={!on}>Off</span>
      <span data-active={on}>On</span>
    </button>
  );
}

/**
 * The full set of controls. Used in the settings drawer and inline on the
 * /privacy-choices page, which works as the standing opt-out link.
 */
export function PrivacyChoicesForm({
  source = "page",
  onDone,
}: {
  source?: ChoiceSource;
  onDone?: () => void;
}) {
  const { ready, model, gpc, saved, current, save } = usePrivacyChoices();
  const [draft, setDraft] = useState<TrackingChoice | null>(null);
  const [status, setStatus] = useState("");
  const choice = draft ?? current;

  function commit(next: TrackingChoice, message: string) {
    save(next, source);
    setDraft(null);
    setStatus(message);
    onDone?.();
  }

  const rows: {
    key: "measurement" | "advertising";
    title: string;
    body: string;
    locked?: boolean;
  }[] = [
    {
      key: "measurement",
      title: "Measurement",
      body: "Counts visits and shows which pages, tools, and comparisons readers use, through analytics tools such as Google Analytics. We look at the totals to fix problems and improve what we publish.",
    },
    {
      key: "advertising",
      title: "Advertising",
      body: "Lets advertising platforms see that a visit came from one of their ads, measure how campaigns perform, and use your visit to show you ads on other sites.",
      locked: choice.doNotSellOrShare,
    },
  ];

  return (
    <div className={styles.form}>
      <p className={styles.formIntro}>
        {model === "ask-first"
          ? "Optional cookies are off unless you switch them on. Change your mind any time; your choice applies to this browser."
          : "Measurement and advertising are on by default. Switch off anything you don't want, or opt out of the sale or sharing of your information. Your choice applies to this browser."}
      </p>

      <ul className={styles.rows}>
        <li className={styles.row}>
          <div>
            <strong>Essential</strong>
            <p>
              Delivers pages securely, keeps your comparison shortlist, and
              remembers the choices you make here. The site can&rsquo;t work
              without these, so they can&rsquo;t be switched off.
            </p>
          </div>
          <span className={styles.always}>Always on</span>
        </li>
        {rows.map((row) => (
          <li key={row.key} className={styles.row}>
            <div>
              <strong>{row.title}</strong>
              <p>{row.body}</p>
              {row.locked && (
                <p className={styles.signal}>
                  Off because you opted out of selling or sharing.
                </p>
              )}
            </div>
            <Switch
              label={`${row.title} cookies`}
              on={choice[row.key] && !row.locked}
              disabled={!ready || row.locked}
              onToggle={() => {
                setStatus("");
                setDraft({ ...choice, [row.key]: !choice[row.key] });
              }}
            />
          </li>
        ))}
        <li className={`${styles.row} ${styles.rowOptOut}`}>
          <div>
            <strong>Do Not Sell or Share My Personal Information</strong>
            <p>
              Stops us from making data about your visit available to
              advertising partners for cross-context behavioral advertising.
              Turning this on also turns Advertising off.
            </p>
            {gpc && (
              <p className={styles.signal}>
                On automatically: your browser sends a Global Privacy Control
                signal.
              </p>
            )}
          </div>
          <Switch
            label="Do Not Sell or Share My Personal Information"
            on={choice.doNotSellOrShare}
            disabled={!ready || gpc}
            onToggle={() => {
              setStatus("");
              const doNotSellOrShare = !choice.doNotSellOrShare;
              setDraft({
                ...choice,
                doNotSellOrShare,
                advertising: doNotSellOrShare ? false : choice.advertising,
              });
            }}
          />
        </li>
      </ul>

      <div className={styles.formActions}>
        <button
          type="button"
          className={styles.primary}
          disabled={!ready}
          onClick={() => commit(choice, "Your choices are saved.")}
        >
          Save my choices
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={!ready}
          onClick={() =>
            commit(
              { measurement: true, advertising: true, doNotSellOrShare: false },
              "All cookies allowed.",
            )
          }
        >
          Allow all
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={!ready}
          onClick={() =>
            commit(
              {
                measurement: false,
                advertising: false,
                doNotSellOrShare: true,
              },
              "Only essential cookies are on.",
            )
          }
        >
          Essential only
        </button>
      </div>
      <p className={styles.meta} role="status">
        {status ||
          (saved
            ? `Last saved ${new Date(saved.savedAt).toLocaleDateString(
                "en-US",
                { month: "long", day: "numeric", year: "numeric" },
              )}.`
            : "")}{" "}
        Read the <Link href="/privacy">privacy notice</Link> for details.
      </p>
    </div>
  );
}

/** Standing footer link to the opt-out controls, with the CPRA toggle mark. */
export function PrivacyChoicesLink() {
  return (
    <Link href="/privacy-choices" className={styles.choicesLink}>
      <PrivacyChoicesIcon />
      Your Privacy Choices
    </Link>
  );
}

function PrivacyChoicesIcon() {
  return (
    <svg viewBox="0 0 30 14" width="26" height="12" aria-hidden>
      <rect x="0.5" y="0.5" width="29" height="13" rx="6.5" fill="#fff" stroke="#0066ff" />
      <path d="M15 0.5h8a6.5 6.5 0 010 13h-8z" fill="#0066ff" />
      <path
        d="M7.5 7.2l1.8 1.8 3.4-3.6"
        fill="none"
        stroke="#0066ff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.2 4.6l4.6 4.8M23.8 4.6l-4.6 4.8"
        stroke="#fff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
