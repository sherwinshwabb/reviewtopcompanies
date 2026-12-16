/**
 * Mortgage match flow: questions, answer labels, and the lead-quality score
 * sent to ByeTalk with each submission (form_id "tpp-mortgage-quiz").
 */

export type LoanGoal = "purchase" | "refinance" | "home-equity" | "explore";
export type LoanAmount =
  | "under-150k"
  | "150k-300k"
  | "300k-500k"
  | "500k-750k"
  | "750k-1m"
  | "1m+"
  | "not-sure";
export type HouseholdIncome =
  | "under-50k"
  | "50k-75k"
  | "75k-100k"
  | "100k-150k"
  | "150k-250k"
  | "250k+";
export type CreditScore =
  | "excellent"
  | "good"
  | "fair"
  | "below-average"
  | "poor"
  | "not-sure";
export type MortgageTimeline =
  | "asap"
  | "within-30-days"
  | "1-3-months"
  | "3-6-months"
  | "6-months-plus"
  | "researching";

export type MortgageAnswers = {
  loanGoal?: LoanGoal;
  loanAmount?: LoanAmount;
  householdIncome?: HouseholdIncome;
  creditScore?: CreditScore;
  timeline?: MortgageTimeline;
  propertyZip?: string;
};

export type MortgageChoiceId = Exclude<keyof MortgageAnswers, "propertyZip">;

export type MortgageOption = { value: string; label: string; detail?: string };

export type MortgageQuestion = {
  id: MortgageChoiceId;
  eyebrow: string;
  prompt: string;
  helper: string;
  layout: "tiles" | "list";
  options: MortgageOption[];
};

export const MORTGAGE_QUESTIONS: MortgageQuestion[] = [
  {
    id: "loanGoal",
    eyebrow: "Your goal",
    prompt: "What are you looking to accomplish?",
    helper: "Pick the one that fits best. You can change it later.",
    layout: "tiles",
    options: [
      { value: "purchase", label: "Purchase a home", detail: "Buy your next place" },
      { value: "refinance", label: "Refinance my mortgage", detail: "Lower your rate or payment" },
      { value: "home-equity", label: "Access my home equity", detail: "Cash-out or HELOC" },
      { value: "explore", label: "Explore my options", detail: "Not sure yet? Start here" },
    ],
  },
  {
    id: "loanAmount",
    eyebrow: "Loan amount",
    prompt: "How much are you looking to borrow?",
    helper: "A rough range is fine. It helps us line up the right loan programs.",
    layout: "list",
    options: [
      { value: "under-150k", label: "Under $150,000" },
      { value: "150k-300k", label: "$150,000–$299,999" },
      { value: "300k-500k", label: "$300,000–$499,999" },
      { value: "500k-750k", label: "$500,000–$749,999" },
      { value: "750k-1m", label: "$750,000–$999,999" },
      { value: "1m+", label: "$1,000,000 or more" },
      { value: "not-sure", label: "Not sure yet" },
    ],
  },
  {
    id: "householdIncome",
    eyebrow: "Household income",
    prompt: "What is your estimated annual household income before taxes?",
    helper: "Include everyone who will be on the loan.",
    layout: "list",
    options: [
      { value: "under-50k", label: "Under $50,000" },
      { value: "50k-75k", label: "$50,000–$74,999" },
      { value: "75k-100k", label: "$75,000–$99,999" },
      { value: "100k-150k", label: "$100,000–$149,999" },
      { value: "150k-250k", label: "$150,000–$249,999" },
      { value: "250k+", label: "$250,000 or more" },
    ],
  },
  {
    id: "creditScore",
    eyebrow: "Credit profile",
    prompt: "What is your estimated credit score?",
    helper: "Your best guess is fine. This won't affect your credit.",
    layout: "list",
    options: [
      { value: "excellent", label: "Excellent", detail: "740+" },
      { value: "good", label: "Good", detail: "680–739" },
      { value: "fair", label: "Fair", detail: "620–679" },
      { value: "below-average", label: "Below average", detail: "580–619" },
      { value: "poor", label: "Below 580" },
      { value: "not-sure", label: "I'm not sure" },
    ],
  },
  {
    id: "timeline",
    eyebrow: "Timing",
    prompt: "When are you looking to move forward?",
    helper: "We'll match the pace of our follow-up to yours.",
    layout: "list",
    options: [
      { value: "asap", label: "As soon as possible" },
      { value: "within-30-days", label: "Within 30 days" },
      { value: "1-3-months", label: "Within 1–3 months" },
      { value: "3-6-months", label: "Within 3–6 months" },
      { value: "6-months-plus", label: "More than 6 months" },
      { value: "researching", label: "Just researching" },
    ],
  },
];

export const ZIP_RE = /^\d{5}$/;

export function answerLabel(id: MortgageChoiceId, value: unknown): string {
  const question = MORTGAGE_QUESTIONS.find((q) => q.id === id);
  const option = question?.options.find((o) => o.value === value);
  if (!option) return "Not specified";
  return option.detail && id === "creditScore"
    ? `${option.label} (${option.detail})`
    : option.label;
}

/** Keeps only known option values, so stored answers are always valid. */
export function sanitizeMortgageAnswers(raw: unknown): MortgageAnswers {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const out: Record<string, string> = {};
  for (const q of MORTGAGE_QUESTIONS) {
    const value = input[q.id];
    if (q.options.some((o) => o.value === value)) out[q.id] = value as string;
  }
  const zip = typeof input.propertyZip === "string" ? input.propertyZip.trim() : "";
  if (ZIP_RE.test(zip)) out.propertyZip = zip;
  return out as MortgageAnswers;
}

export type MortgageTier = "Ready to Lend" | "Qualified" | "Nurture";

export type MortgageQualification = {
  score: number;
  tier: MortgageTier;
  qualifierAnswer: string;
};

const AMOUNT_POINTS: Record<string, number> = {
  "1m+": 20,
  "750k-1m": 20,
  "500k-750k": 18,
  "300k-500k": 15,
  "150k-300k": 10,
  "under-150k": 5,
  "not-sure": 3,
};
const INCOME_POINTS: Record<string, number> = {
  "250k+": 20,
  "150k-250k": 18,
  "100k-150k": 15,
  "75k-100k": 11,
  "50k-75k": 7,
  "under-50k": 3,
};
const CREDIT_POINTS: Record<string, number> = {
  excellent: 25,
  good: 20,
  fair: 12,
  "below-average": 5,
  poor: 0,
  "not-sure": 6,
};
const TIMELINE_POINTS: Record<string, number> = {
  asap: 20,
  "within-30-days": 20,
  "1-3-months": 14,
  "3-6-months": 8,
  "6-months-plus": 3,
  researching: 0,
};
const GOAL_POINTS: Record<string, number> = {
  purchase: 10,
  refinance: 10,
  "home-equity": 8,
  explore: 3,
};

export function scoreMortgageLead(
  answers: MortgageAnswers,
): MortgageQualification {
  const pts = (table: Record<string, number>, key?: string) =>
    (key && table[key]) || 0;
  const score = Math.min(
    100,
    5 +
      pts(GOAL_POINTS, answers.loanGoal) +
      pts(AMOUNT_POINTS, answers.loanAmount) +
      pts(INCOME_POINTS, answers.householdIncome) +
      pts(CREDIT_POINTS, answers.creditScore) +
      pts(TIMELINE_POINTS, answers.timeline),
  );
  const tier: MortgageTier =
    score >= 70 ? "Ready to Lend" : score >= 45 ? "Qualified" : "Nurture";

  const qualifierAnswer = [
    `Goal: ${answerLabel("loanGoal", answers.loanGoal)}`,
    `Amount: ${answerLabel("loanAmount", answers.loanAmount)}`,
    `Income: ${answerLabel("householdIncome", answers.householdIncome)}`,
    `Credit: ${answerLabel("creditScore", answers.creditScore)}`,
    `Timeline: ${answerLabel("timeline", answers.timeline)}`,
    `ZIP: ${answers.propertyZip || "Not specified"}`,
  ].join(" | ");

  return { score, tier, qualifierAnswer };
}
