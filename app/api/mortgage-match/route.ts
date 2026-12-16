import { NextRequest, NextResponse } from "next/server";
import {
  cleanString,
  LEAD_NOT_SAVED_ERROR,
  markUnfinished,
  readRequestMeta,
  readUtms,
  submitLeadToCrm,
  validateContact,
  validatePartialContact,
  type ContactInput,
  type CrmLeadPayload,
} from "@/lib/crm";
import {
  answerLabel,
  sanitizeMortgageAnswers,
  scoreMortgageLead,
  ZIP_RE,
} from "@/lib/mortgage-match";

type MortgageMatchRequestBody = ContactInput & {
  answers?: unknown;
  landingPageUrl?: unknown;
  referrerUrl?: unknown;
  utms?: unknown;
  /** Set by the page's leave-beacon for forms that were never submitted. */
  partial?: unknown;
  lastStep?: unknown;
};

const FORM_URL = "https://topproviderpicks.com/mortgages/match";

export async function POST(request: NextRequest) {
  let body: MortgageMatchRequestBody;
  try {
    body = (await request.json()) as MortgageMatchRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const isPartial = body.partial === true;
  const validated = isPartial
    ? validatePartialContact(body)
    : validateContact(body);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }
  const { contact } = validated;

  const answers = sanitizeMortgageAnswers(body.answers);
  if (!isPartial && !ZIP_RE.test(answers.propertyZip ?? "")) {
    return NextResponse.json(
      { error: "Please enter a valid 5-digit ZIP code." },
      { status: 400 },
    );
  }
  const qualification = scoreMortgageLead(answers);

  const { original_utm_source, ...utms } = readUtms(body.utms, {
    source: "tpp",
    medium: "paid-quiz",
    campaign: "tpp-mortgage-quiz",
  });

  const lead: CrmLeadPayload = {
    form_id: "tpp-mortgage-quiz",
    form_name: "Top Provider Picks — Mortgage Match",
    form_url: FORM_URL,
    landing_page_url: cleanString(body.landingPageUrl, 500) || FORM_URL,
    referrer_url: cleanString(body.referrerUrl, 500) || null,
    first_name: contact.firstName,
    last_name: contact.lastName,
    email: contact.email,
    phone: contact.phone,
    message: [
      `Mortgage Tier: ${qualification.tier} (${qualification.score}/100)`,
      qualification.qualifierAnswer,
    ].join("\n"),
    consent: true,
    ...utms,
    qualifier_label: "Mortgage Match Profile",
    qualifier_answer: qualification.qualifierAnswer,
    ...readRequestMeta(request),
    custom_fields: {
      source_site: "topproviderpicks.com",
      funnel: "mortgage",
      loan_goal: answers.loanGoal || null,
      loan_amount: answers.loanAmount || null,
      household_income: answers.householdIncome || null,
      credit_score: answers.creditScore || null,
      timeline: answers.timeline || null,
      property_zip: answers.propertyZip || null,
      loan_goal_label: answerLabel("loanGoal", answers.loanGoal),
      loan_amount_label: answerLabel("loanAmount", answers.loanAmount),
      household_income_label: answerLabel(
        "householdIncome",
        answers.householdIncome,
      ),
      credit_score_label: answerLabel("creditScore", answers.creditScore),
      timeline_label: answerLabel("timeline", answers.timeline),
      qualification_tier: qualification.tier,
      qualification_score: qualification.score,
      original_utm_source,
    },
  };

  const delivery = await submitLeadToCrm(
    isPartial
      ? markUnfinished(lead, cleanString(body.lastStep, 60) || "contact form")
      : lead,
  );

  if (!delivery.ok) {
    return NextResponse.json({ error: LEAD_NOT_SAVED_ERROR }, { status: 502 });
  }

  return NextResponse.json(
    isPartial
      ? { ok: true }
      : { ok: true, crmDelivered: true, submissionId: delivery.submissionId },
  );
}
