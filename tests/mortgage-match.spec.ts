import { test, expect } from "@playwright/test";
import {
  sanitizeMortgageAnswers,
  scoreMortgageLead,
} from "../lib/mortgage-match";

test("mortgage scoring tiers and answer sanitizing", () => {
  const strong = scoreMortgageLead({
    loanGoal: "purchase",
    loanAmount: "300k-500k",
    householdIncome: "100k-150k",
    creditScore: "excellent",
    timeline: "within-30-days",
    propertyZip: "92660",
  });
  expect(strong.tier).toBe("Ready to Lend");
  expect(strong.qualifierAnswer).toContain("ZIP: 92660");

  const early = scoreMortgageLead({
    loanGoal: "explore",
    loanAmount: "not-sure",
    householdIncome: "under-50k",
    creditScore: "poor",
    timeline: "researching",
  });
  expect(early.tier).toBe("Nurture");

  expect(
    sanitizeMortgageAnswers({
      loanGoal: "purchase",
      loanAmount: "<script>",
      propertyZip: "1234",
    }),
  ).toEqual({ loanGoal: "purchase" });
});

test("mortgage match page renders as a noindex landing page with alias", async ({
  request,
}) => {
  const res = await request.get("/mortgages/match");
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html.match(/<h1(?:\s|>)/g)?.length).toBe(1);
  expect(html).toMatch(/name="robots" content="noindex, follow"/);
  expect(html).toContain("header-lp");
  expect(html).toContain("not a lender");

  const alias = await request.get("/mortgage-match", { maxRedirects: 0 });
  expect(alias.status()).toBe(308);
  expect(alias.headers().location).toBe("/mortgages/match");
});

test("POST /api/mortgage-match rejects a missing ZIP and forwards a valid lead", async ({
  request,
}) => {
  const { createServer } = await import("node:http");
  const received: Array<Record<string, unknown>> = [];
  const mockCrm = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      received.push(JSON.parse(raw));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ success: true, submission_id: "sub-mort-1" }));
    });
  });
  await new Promise<void>((resolve) =>
    mockCrm.listen(3199, "127.0.0.1", resolve),
  );

  const contact = {
    firstName: "Jane",
    lastName: "Doe",
    email: "jane@example.com",
    phone: "5558675309",
    consent: true,
  };
  try {
    const noZip = await request.post("/api/mortgage-match", {
      data: { ...contact, answers: { loanGoal: "purchase" } },
    });
    expect(noZip.status()).toBe(400);
    expect(received).toHaveLength(0);

    const ok = await request.post("/api/mortgage-match", {
      data: {
        ...contact,
        answers: {
          loanGoal: "refinance",
          loanAmount: "500k-750k",
          householdIncome: "150k-250k",
          creditScore: "good",
          timeline: "asap",
          propertyZip: "78701",
        },
      },
    });
    expect(ok.status()).toBe(200);
    expect(await ok.json()).toMatchObject({
      ok: true,
      submissionId: "sub-mort-1",
    });
    expect(received).toHaveLength(1);
    const lead = received[0];
    expect(lead.form_id).toBe("tpp-mortgage-quiz");
    expect(lead.utm_campaign).toBe("tpp-mortgage-quiz");
    expect(lead.custom_fields).toMatchObject({
      funnel: "mortgage",
      loan_goal: "refinance",
      property_zip: "78701",
      credit_score_label: "Good (680–739)",
    });
  } finally {
    await new Promise<void>((resolve) => mockCrm.close(() => resolve()));
  }
});

test("mortgage flow walks all six questions and shows submission received", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const payloads: Array<Record<string, unknown>> = [];
  await page.route("**/api/mortgage-match", async (route) => {
    payloads.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, submissionId: "abcd1234-ef" }),
    });
  });

  await page.goto("/mortgages/match?utm_source=google&utm_campaign=mtg-test");
  await expect(page.locator(".desktop-nav")).toHaveCount(0);

  await page.getByRole("radio", { name: /Purchase a home/ }).click();
  await page.getByRole("radio", { name: /\$300,000–\$499,999/ }).click();
  await page.getByRole("radio", { name: /\$100,000–\$149,999/ }).click();
  await page.getByRole("radio", { name: /Excellent/ }).click();
  await page.getByRole("radio", { name: /Within 30 days/ }).click();

  await page.getByLabel("Property ZIP code").fill("92660");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("First name").fill("Jane");
  await page.getByLabel("Last name").fill("Doe");
  await page.getByLabel("Email address").fill("jane@example.com");
  await page.getByLabel("Phone number").fill("5558675309");
  await expect(page.getByLabel("Phone number")).toHaveValue("(555) 867-5309");
  await page.getByRole("button", { name: /Get My Best Fit/ }).click();

  await expect(page.getByText("Submission received")).toBeVisible({
    timeout: 10_000,
  });
  await expect(
    page.getByText(/A team member will be reaching out shortly/),
  ).toBeVisible();

  expect(payloads).toHaveLength(1);
  expect(payloads[0].answers).toEqual({
    loanGoal: "purchase",
    loanAmount: "300k-500k",
    householdIncome: "100k-150k",
    creditScore: "excellent",
    timeline: "within-30-days",
    propertyZip: "92660",
  });
  expect(payloads[0].utms).toMatchObject({
    utm_source: "google",
    utm_campaign: "mtg-test",
  });
});
