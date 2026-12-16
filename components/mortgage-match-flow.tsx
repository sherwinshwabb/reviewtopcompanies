"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  answerLabel,
  MORTGAGE_QUESTIONS,
  ZIP_RE,
  type MortgageAnswers,
  type MortgageChoiceId,
} from "@/lib/mortgage-match";
import { useUnfinishedLeadBeacon } from "./use-unfinished-lead";
import styles from "./mortgage-match-flow.module.css";

const ZIP_STEP = MORTGAGE_QUESTIONS.length;
const CONTACT_STEP = ZIP_STEP + 1;
const TOTAL_STEPS = CONTACT_STEP + 1;
const MATCHING_MS = 2400;

const MATCHING_STEPS = [
  "Reviewing your goals",
  "Checking loan programs near you",
  "Finding your best fit",
];

function readUtmParams() {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  return {
    utm_source: params.get("utm_source") || undefined,
    utm_medium: params.get("utm_medium") || undefined,
    utm_campaign: params.get("utm_campaign") || undefined,
    utm_content: params.get("utm_content") || undefined,
    utm_term: params.get("utm_term") || undefined,
  };
}

function formatPhone(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^1(?=\d{10})/, "").slice(0, 10);
  if (d.length < 4) return d;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

function GoalIcon({ goal }: { goal: string }) {
  const common = {
    width: 34,
    height: 34,
    viewBox: "0 0 32 32",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (goal) {
    case "purchase":
      return (
        <svg {...common}>
          <path d="M4 15 16 5l12 10" />
          <path d="M7 13v14h18V13" />
          <circle cx="16" cy="18" r="2.6" />
          <path d="M16 20.6V24M16 22.5h2" />
        </svg>
      );
    case "refinance":
      return (
        <svg {...common}>
          <path d="M25 12a9.5 9.5 0 0 0-17.4-2.6" />
          <path d="M7 4.5v5h5" />
          <path d="M7 20a9.5 9.5 0 0 0 17.4 2.6" />
          <path d="M25 27.5v-5h-5" />
          <path d="M18.4 13.2c-.5-.8-1.4-1.2-2.4-1.2-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-1.9-.4-2.4-1.2M16 10.5V12M16 20v1.5" />
        </svg>
      );
    case "home-equity":
      return (
        <svg {...common}>
          <path d="M3 14 13 6l10 8" />
          <path d="M5.5 12.5V25h8" />
          <rect x="16" y="17" width="13" height="9" rx="2" />
          <circle cx="22.5" cy="21.5" r="2" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="12" />
          <path d="m20.5 11.5-2.8 6.2-6.2 2.8 2.8-6.2Z" />
        </svg>
      );
  }
}

function CheckGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m5 12.5 4.2 4.2L19 7" />
    </svg>
  );
}

function LockGlyph() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden
    >
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function MortgageMatchFlow() {
  const [answers, setAnswers] = useState<MortgageAnswers>({});
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [zip, setZip] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"flow" | "matching" | "done">("flow");
  const [matchingIndex, setMatchingIndex] = useState(0);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const firstNameRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (advanceTimer.current) clearTimeout(advanceTimer.current);
    },
    [],
  );

  const frameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== "flow") return;
    const top = frameRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) {
      window.scrollBy({ top: top - 16, behavior: "smooth" });
    }
    if (step === ZIP_STEP) zipRef.current?.focus({ preventScroll: true });
    if (step === CONTACT_STEP)
      firstNameRef.current?.focus({ preventScroll: true });
  }, [step, phase]);

  useEffect(() => {
    if (phase !== "matching") return;
    const id = setInterval(
      () => setMatchingIndex((i) => Math.min(i + 1, MATCHING_STEPS.length - 1)),
      MATCHING_MS / MATCHING_STEPS.length,
    );
    return () => clearInterval(id);
  }, [phase]);

  useUnfinishedLeadBeacon(
    "/api/mortgage-match",
    step === CONTACT_STEP && phase === "flow",
    () => ({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      phone: phone.replace(/\D/g, ""),
      answers: { ...answers, propertyZip: zip },
      lastStep: "contact form",
      landingPageUrl: window.location.href,
      referrerUrl: document.referrer || undefined,
      utms: readUtmParams(),
    }),
  );

  const progress =
    phase === "flow" ? Math.round((step / TOTAL_STEPS) * 100) : 100;

  function goTo(next: number) {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setDirection(next < step ? "back" : "forward");
    setError(null);
    setStep(next);
  }

  function choose(id: MortgageChoiceId, value: string) {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setError(null);
    const from = step;
    advanceTimer.current = setTimeout(() => {
      setDirection("forward");
      setStep(from + 1);
    }, 220);
  }

  function submitZip(e: React.FormEvent) {
    e.preventDefault();
    if (!ZIP_RE.test(zip)) {
      setError("Enter a valid 5-digit ZIP code.");
      return;
    }
    setAnswers((prev) => ({ ...prev, propertyZip: zip }));
    goTo(CONTACT_STEP);
  }

  async function submitContact(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const digits = phone.replace(/\D/g, "");
    if (!firstName.trim() || !lastName.trim()) {
      setError("Please enter your first and last name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (digits.length < 10) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }
    if (!consent) {
      setError("Please check the consent box so a team member can reach you.");
      return;
    }

    setPhase("matching");
    setMatchingIndex(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const minDelay = new Promise((r) => setTimeout(r, MATCHING_MS));

    try {
      const response = await fetch("/api/mortgage-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phone: digits,
          consent,
          answers: { ...answers, propertyZip: zip },
          landingPageUrl: window.location.href,
          referrerUrl: document.referrer || undefined,
          utms: readUtmParams(),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        submissionId?: string | null;
      };
      await minDelay;
      if (!response.ok || !data.ok) {
        setPhase("flow");
        setError(
          data.error || "We couldn't send your request. Please try again.",
        );
        return;
      }
      setSubmissionId(data.submissionId ?? null);
      setPhase("done");
    } catch {
      await minDelay;
      setPhase("flow");
      setError("Connection problem. Please check your internet and try again.");
    }
  }

  const question = step < ZIP_STEP ? MORTGAGE_QUESTIONS[step] : null;
  const stageClass = `${styles.stage} ${
    direction === "back" ? styles.stageBack : ""
  }`;

  if (phase === "matching") {
    return (
      <section className={styles.shell}>
        <div className={styles.center} aria-live="polite">
          <div className={styles.matchingOrb} aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <h1 className={styles.matchingTitle}>
            One moment, {firstName.trim() || "there"}…
          </h1>
          <ul className={styles.matchingList}>
            {MATCHING_STEPS.map((label, i) => (
              <li
                key={label}
                className={
                  i < matchingIndex
                    ? styles.matchingDone
                    : i === matchingIndex
                      ? styles.matchingActive
                      : ""
                }
              >
                <span className={styles.matchingDot}>
                  {i < matchingIndex && <CheckGlyph size={12} />}
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  if (phase === "done") {
    const summary: { label: string; value: string }[] = [
      { label: "Goal", value: answerLabel("loanGoal", answers.loanGoal) },
      { label: "Loan amount", value: answerLabel("loanAmount", answers.loanAmount) },
      { label: "Credit", value: answerLabel("creditScore", answers.creditScore) },
      { label: "Timing", value: answerLabel("timeline", answers.timeline) },
      { label: "Property ZIP", value: zip },
    ];
    return (
      <section className={styles.shell}>
        <div className={styles.done}>
          <div className={styles.successBadge} aria-hidden>
            <svg viewBox="0 0 80 80">
              <circle className={styles.successRing} cx="40" cy="40" r="36" />
              <path className={styles.successCheck} d="m25 41 10 10 21-22" />
            </svg>
          </div>
          <span className={styles.doneEyebrow}>Submission received</span>
          <h1 className={styles.doneTitle}>
            You&rsquo;re all set, {firstName.trim()}.
          </h1>
          <p className={styles.doneLead}>
            A team member will be reaching out shortly with the best fit for
            you. Keep your phone nearby.
          </p>

          <div className={styles.doneGrid}>
            <div className={styles.doneCard}>
              <h2>What happens next</h2>
              <ol className={styles.timeline}>
                <li className={styles.timelineDone}>
                  <span className={styles.timelineDot}>
                    <CheckGlyph size={12} />
                  </span>
                  <div>
                    <strong>Request received</strong>
                    <span>Your answers are saved and in our queue.</span>
                  </div>
                </li>
                <li className={styles.timelineActive}>
                  <span className={styles.timelineDot} />
                  <div>
                    <strong>A team member reaches out</strong>
                    <span>
                      Shortly, by phone or email at {email.trim()}.
                    </span>
                  </div>
                </li>
                <li>
                  <span className={styles.timelineDot} />
                  <div>
                    <strong>Compare your options</strong>
                    <span>
                      Review real Loan Estimates side by side before you
                      commit to anything.
                    </span>
                  </div>
                </li>
              </ol>
            </div>

            <div className={styles.doneCard}>
              <h2>Your request</h2>
              <dl className={styles.summaryList}>
                {summary.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
              {submissionId && (
                <p className={styles.reference}>
                  Reference #{submissionId.slice(0, 8).toUpperCase()}
                </p>
              )}
            </div>
          </div>

          <div className={styles.doneFooter}>
            <Link href="/guides/compare-mortgage-estimates">
              While you wait: how to compare Loan Estimates →
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.shell}>
      <div className={styles.frame} ref={frameRef}>
        <div className={styles.topBar}>
          {step > 0 ? (
            <button
              type="button"
              className={styles.backButton}
              onClick={() => goTo(step - 1)}
              aria-label="Go back"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M15 5l-7 7 7 7" />
              </svg>
              Back
            </button>
          ) : (
            <span className={styles.topNote}>Takes about 60 seconds</span>
          )}
          <span className={styles.stepCount}>
            Step {step + 1} of {TOTAL_STEPS}
          </span>
        </div>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Progress"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={styles.progressFill} style={{ width: `${Math.max(progress, 4)}%` }} />
        </div>

        {question ? (
          <div key={question.id} className={stageClass}>
            <span className={styles.eyebrow}>{question.eyebrow}</span>
            <h1 className={styles.prompt}>{question.prompt}</h1>
            <p className={styles.helper}>{question.helper}</p>

            <div
              className={
                question.layout === "tiles" ? styles.tiles : styles.list
              }
              role="radiogroup"
              aria-label={question.prompt}
            >
              {question.options.map((opt) => {
                const selected = answers[question.id] === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`${
                      question.layout === "tiles" ? styles.tile : styles.row
                    } ${selected ? styles.selected : ""}`}
                    onClick={() => choose(question.id, opt.value)}
                  >
                    {question.layout === "tiles" ? (
                      <>
                        <span className={styles.tileIcon}>
                          <GoalIcon goal={opt.value} />
                        </span>
                        <span className={styles.tileLabel}>{opt.label}</span>
                        {opt.detail && (
                          <span className={styles.tileDetail}>
                            {opt.detail}
                          </span>
                        )}
                        <span className={styles.tileCheck}>
                          <CheckGlyph size={13} />
                        </span>
                      </>
                    ) : (
                      <>
                        <span className={styles.radio} aria-hidden>
                          <CheckGlyph size={12} />
                        </span>
                        <span className={styles.rowLabel}>{opt.label}</span>
                        {opt.detail && (
                          <span className={styles.rowDetail}>{opt.detail}</span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : step === ZIP_STEP ? (
          <form
            key="zip"
            className={stageClass}
            onSubmit={submitZip}
            noValidate
          >
            <span className={styles.eyebrow}>Property location</span>
            <h1 className={styles.prompt}>
              What is the ZIP code of the property you&rsquo;re looking to
              finance?
            </h1>
            <p className={styles.helper}>
              Loan programs and rates vary by location. Buying and haven&rsquo;t
              picked a home yet? Use the ZIP where you&rsquo;re shopping.
            </p>
            <div className={styles.zipWrap}>
              <label htmlFor="mortgage-zip" className={styles.srOnly}>
                Property ZIP code
              </label>
              <svg className={styles.zipPin} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
              <input
                ref={zipRef}
                id="mortgage-zip"
                className={styles.zipInput}
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="ZIP code"
                maxLength={5}
                value={zip}
                onChange={(e) => {
                  setZip(e.target.value.replace(/\D/g, "").slice(0, 5));
                  setError(null);
                }}
              />
            </div>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              className={styles.primary}
              disabled={zip.length !== 5}
            >
              Continue
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
        ) : (
          <form
            key="contact"
            className={stageClass}
            onSubmit={submitContact}
            noValidate
          >
            <span className={styles.eyebrow}>Last step</span>
            <h1 className={styles.prompt}>
              Where should we reach you with your best fit?
            </h1>
            <p className={styles.helper}>
              A real person reviews your answers. No spam, and no hard credit
              pull to get started.
            </p>

            <div className={styles.fields}>
              <div className={styles.field}>
                <input
                  ref={firstNameRef}
                  id="mortgage-first-name"
                  autoComplete="given-name"
                  placeholder=" "
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <label htmlFor="mortgage-first-name">First name</label>
              </div>
              <div className={styles.field}>
                <input
                  id="mortgage-last-name"
                  autoComplete="family-name"
                  placeholder=" "
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
                <label htmlFor="mortgage-last-name">Last name</label>
              </div>
              <div className={`${styles.field} ${styles.fieldWide}`}>
                <input
                  id="mortgage-email"
                  type="email"
                  autoComplete="email"
                  placeholder=" "
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <label htmlFor="mortgage-email">Email address</label>
              </div>
              <div className={`${styles.field} ${styles.fieldWide}`}>
                <input
                  id="mortgage-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder=" "
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                />
                <label htmlFor="mortgage-phone">Phone number</label>
              </div>
            </div>

            <label className={styles.consent}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                By clicking &ldquo;Get My Best Fit,&rdquo; I agree to the{" "}
                <Link href="/privacy" target="_blank">
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link href="/terms" target="_blank">
                  Terms
                </Link>
                , and consent to be contacted by Top Provider Picks and its
                mortgage partners by phone, SMS, or email at the number and
                email provided, including via automated dialing or prerecorded
                messages, even if on a Do Not Call list. Consent is not
                required to obtain a loan. Message and data rates may apply.
              </span>
            </label>

            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}

            <button type="submit" className={styles.primary}>
              Get My Best Fit
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
        )}

        <ul className={styles.trust}>
          <li>
            <CheckGlyph size={14} /> No impact to your credit score
          </li>
          <li>
            <LockGlyph /> Secure &amp; encrypted
          </li>
          <li>
            <CheckGlyph size={14} /> Free, no obligation
          </li>
        </ul>
      </div>
    </section>
  );
}
