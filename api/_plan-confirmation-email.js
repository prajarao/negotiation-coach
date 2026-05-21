/**
 * Shared plan / welcome email (Resend). Used by the HTTP route and by webhooks
 * so we never self-fetch over HTTP (Vercel Deployment Protection breaks that).
 */
import { Resend } from "resend";

const planDetails = {
  free: {
    name: "Free Plan",
    features: ["Coach Tab Only", "1 Coaching Session"],
    price: "Free",
  },
  student_plus: {
    name: "Student Plus",
    features: [
      "Students hub — benchmarks, compare offers, career paths, campus verification",
      "Coach chat strip on Students only (negotiation toolkit tabs unlock with Sprint / Pro)",
      "30 days of full access from purchase (or until your campus-granted end date)",
      "Designed for students and campus partners — invite codes at checkout where applicable",
    ],
    price: "$19.99",
  },
  sprint: {
    name: "Offer Sprint",
    features: [
      "Coach, Benchmark, Counter-offer calculator (incl. 4-year totals), Recruiter role-play, Log win",
      "30 days of full access from purchase (unlimited use during that window)",
      "Multi-currency salary benchmark (US, UK, India+)",
      "LinkedIn job search shortcut from coach",
      "Email recaps when you use benchmark, calculator, or role-play",
    ],
    price: "$29",
  },
  pro: {
    name: "Offer in Hand",
    features: [
      "Everything in Offer Sprint, with no expiration",
      "Pro-only tabs: Templates, Playbook & History",
      "Same calculator & 4-year comparison — available as long as your account stays Pro",
      "Priority support",
      "New Pro-tier features as we release them",
    ],
    price: "$49",
  },
  /** Invite-only Clerk flow — not Stripe; Clerk webhook sends plan identifier `marketing_intern` */
  marketing_intern: {
    name: "Marketing intern — full workspace",
    features: [
      "Full OfferAdvisor access (same tooling as Offer in Hand + BRIDGE for Students) for demos and screenshots",
      "Coach, benchmarks, counter-offer calculator, templates, playbook, mock interview, Students hub — use what fits your storyline",
      "For OfferAdvisor‑approved marketing, education, and social content only — not personal job search unless your program says otherwise",
    ],
    price: "Program access · not for sale",
  },
};

/**
 * @param {{ userEmail: string, userName?: string|null, plan: string, checkoutSessionId?: string|null }} payload  plan may include `marketing_intern` for interns
 * @returns {Promise<{ ok: true, messageId: string } | { ok: false, status: number, error: string }>}
 */
export async function sendPlanConfirmationEmail(payload) {
  const { userEmail, userName, plan, checkoutSessionId } = payload || {};

  if (!process.env.RESEND_API_KEY) {
    return { ok: false, status: 500, error: "Email provider not configured" };
  }
  if (!userEmail || !plan) {
    return { ok: false, status: 400, error: "Missing email or plan" };
  }

  const isMarketingInternWelcome = plan === "marketing_intern";
  const planInfo = planDetails[plan] || planDetails.free;
  const resend = new Resend(process.env.RESEND_API_KEY);

  const featureList = planInfo.features
    .map((f) => `<li style="margin-bottom: 8px; color: #333;">${f}</li>`)
    .join("");

  const greetingName = userName ? String(userName).split(" ")[0] : "there";

  /** Paid Stripe tier vs marketing intern vs generic */
  const leadParagraphs = isMarketingInternWelcome
    ? `
              <p>Thanks for signing up.</p>
              <p>You now have <strong>full access to OfferAdvisor</strong> so your team can create marketing and social content grounded in how the product really works.</p>
              <p>Use this workspace for OfferAdvisor‑approved demos, screenshots, walkthrough posts, school/campus collaborations, or other collateral we’ve asked you to highlight — please don’t treat it like a consumer subscription for unrelated personal use unless we’ve cleared that separately.</p>
            `
    : `
              <p>Thanks for upgrading! Your payment was successful and your plan is now active.</p>
            `;

  const afterPlanHint = isMarketingInternWelcome
    ? `<p style="color: #666;">When in doubt about tone, claims you can make, or what to ship publicly, ping us — we’d rather revise a draft once than unwind the wrong takeaway.</p>`
    : `
              <p style="color: #666;">
                You're all set to start negotiating with confidence. Use the AI coach to practice, calculate counter-offers, and track your outcomes.
              </p>
            `;

  const ctaLabel = isMarketingInternWelcome ? "Open OfferAdvisor →" : "Start Your First Session →";

  const nextStepsOl = isMarketingInternWelcome
    ? `
              <ol style="color: #666; padding-left: 20px;">
                <li style="margin-bottom: 10px;"><strong>Sign in at offeradvisor.ai</strong> and confirm you can reach every tab — especially BRIDGE if you’ll feature students &amp; campus flows</li>
                <li style="margin-bottom: 10px;"><strong>Capture real flows</strong> (Coach, benchmarks, calculator, templates) rather than mocking UI — reviewers trust authentic pixels</li>
                <li style="margin-bottom: 10px;"><strong>Draft captions or threads</strong> next to screenshots so marketing and product can sanity-check wording fast</li>
                <li><strong>Questions or edge cases?</strong> Email support@offeradvisor.ai — we’re happy to help before you publish</li>
              </ol>
            `
    : `
              <ol style="color: #666; padding-left: 20px;">
                <li style="margin-bottom: 10px;"><strong>Open the app</strong> and explore the Coach tab to practice your negotiation pitch</li>
                <li style="margin-bottom: 10px;"><strong>Check salary benchmarks</strong> for your role & location</li>
                <li style="margin-bottom: 10px;"><strong>Calculate your counter-offer</strong> with the 4-year projection tool</li>
                <li><strong>Track outcomes</strong> to measure your success</li>
              </ol>
            `;

  const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
              line-height: 1.6;
              color: #333;
              background: #f9fafb;
            }
            .container {
              max-width: 600px;
              margin: 0 auto;
              background: white;
              border-radius: 8px;
              overflow: hidden;
              box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            }
            .header {
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              color: white;
              padding: 40px 20px;
              text-align: center;
            }
            .header h1 {
              margin: 0;
              font-size: 28px;
              font-weight: 700;
            }
            .content {
              padding: 40px;
            }
            .greeting {
              font-size: 16px;
              margin-bottom: 20px;
              color: #555;
            }
            .plan-box {
              background: #f0f4ff;
              border-left: 4px solid #667eea;
              padding: 20px;
              border-radius: 6px;
              margin: 30px 0;
            }
            .plan-name {
              font-size: 20px;
              font-weight: 700;
              color: #667eea;
              margin-bottom: 10px;
            }
            .plan-price {
              font-size: 24px;
              font-weight: 700;
              color: #333;
              margin-bottom: 15px;
            }
            .features-list {
              list-style: none;
              padding: 0;
              margin: 0;
            }
            .features-list li {
              padding-left: 24px;
              position: relative;
            }
            .features-list li:before {
              content: "✓";
              position: absolute;
              left: 0;
              color: #667eea;
              font-weight: bold;
            }
            .cta-button {
              display: inline-block;
              background: #667eea;
              color: white;
              padding: 14px 32px;
              border-radius: 6px;
              text-decoration: none;
              font-weight: 600;
              margin-top: 20px;
              transition: background 0.3s;
            }
            .cta-button:hover {
              background: #5568d3;
            }
            .divider {
              border-top: 1px solid #e5e7eb;
              margin: 30px 0;
            }
            .footer {
              background: #f9fafb;
              padding: 20px;
              text-align: center;
              font-size: 12px;
              color: #999;
              border-top: 1px solid #e5e7eb;
            }
            .receipt-ref {
              font-family: monospace;
              font-size: 12px;
              color: #999;
              margin-top: 10px;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Welcome to OfferAdvisor</h1>
            </div>
            
            <div class="content">
              <div class="greeting">
                Hi ${greetingName},
              </div>

              ${leadParagraphs}
              
              <div class="plan-box">
                <div class="plan-name">${planInfo.name}</div>
                <div class="plan-price">${planInfo.price}</div>
                <ul class="features-list">
                  ${featureList}
                </ul>
              </div>
              
              ${afterPlanHint}
              
              <a href="https://offeradvisor.ai/dashboard" class="cta-button">
                ${ctaLabel}
              </a>
              
              <div class="divider"></div>
              
              <h3 style="margin-top: 30px; margin-bottom: 15px;">Next Steps:</h3>
              ${nextStepsOl}
              
              <p style="color: #999; font-size: 14px; margin-top: 20px;">
                Questions? Email us at support@offeradvisor.ai
              </p>
            </div>
            
            <div class="footer">
              <p style="margin: 0 0 10px 0;">© 2025 OfferAdvisor. All rights reserved.</p>
              <div class="receipt-ref">
                Order ID: ${checkoutSessionId ? String(checkoutSessionId).substring(0, 12) : "N/A"}
              </div>
            </div>
          </div>
        </body>
      </html>
    `;

  try {
    const result = await resend.emails.send({
      from: "OfferAdvisor <noreply@offeradvisor.ai>",
      to: userEmail,
      subject: isMarketingInternWelcome
        ? "Welcome aboard — OfferAdvisor marketing workspace"
        : `Welcome to ${planInfo.name}! 🎉`,
      html,
      replyTo: "support@offeradvisor.ai",
    });

    console.log(`✓ Plan confirmation email sent to ${userEmail}`, result);
    const messageId = result?.data?.id ?? result?.id ?? null;
    return { ok: true, messageId: messageId || "sent" };
  } catch (error) {
    console.error("Email send error:", error);
    return { ok: false, status: 500, error: error.message || String(error) };
  }
}
