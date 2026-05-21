# LinkedIn carousel: “What we shipped today”

Companion doc for **[public/linkedin-carousel-what-we-shipped.html](../public/linkedin-carousel-what-we-shipped.html)** — open locally or at **`https://offeradvisor.ai/linkedin-carousel-what-we-shipped.html`** once deployed from `public/`. Then use Chrome/Edge **Print → Save as PDF**, upload to LinkedIn as a document carousel.

## Dimensions & export

| Setting | Value |
|--------|--------|
| Slide size (design) | **1080 × 1350 px** (portrait, LinkedIn-friendly) |
| Font pairing | **DM Serif Display** (headlines) + **Instrument Sans** (body) — matches marketing |

### Generate PDF

1. Open `linkedin-carousel-what-we-shipped.html` locally (`public/` is copied to site root in production, or open the file directly).
2. **Print** (`Ctrl+P`) → **Save as PDF**.
3. In print dialog: enable **Background graphics** so gradients/colors render.
4. If pages clip: set margins to **None** / **Minimum** and scale **100%**.
5. Upload the PDF to LinkedIn → **Create post** → **Add document** → choose **Carousel**.

### Post accessibility

- Add alt text summarizing the carousel (e.g. “Nine-slide launch story: BRIDGE for students today, problem framing, product screenshots for workspace / benchmarks / compare / homepage / features, partnerships, CTA.”).

---

## Optional real screenshots (GTM polish)

Place **PNG** exports (roughly **~2000px wide**, or 2× the mock width) under **`public/carousel-assets/`**. When present, they replace the CSS mock inside each slide frame; if missing, the deck falls back to built-in illustrations so you can export PDF immediately.

| File | Suggested capture |
|------|-------------------|
| `slide-03-bridge-tab.png` | App: **BRIDGE · students** tab — chips + About BRIDGE |
| `slide-04-benchmark.png` | BRIDGE **Offers & pay** — benchmark / stat strip + coach |
| `slide-05-compare.png` | **Compare two offers** flow or side-by-side cards |
| `slide-06-homepage.png` | Student hero (`/?audience=student` or `/students`) + CTAs |
| `slide-07-features.png` | Marketing **Features** carousel (cards + dots) |

---

## Slide outline (marketing narrative)

1. **Launch hook** — BRIDGE shipped today; student GTM framing  
2. **Problem** — first-offer anxiety; speed vs clarity  
3. **Product** — BRIDGE tab workspace (screenshot slot)  
4. **Benefit** — market clarity / benchmark (screenshot slot)  
5. **Benefit** — compare two paths (screenshot slot)  
6. **Acquisition** — homepage / campaign hook (screenshot slot)  
7. **Proof** — features carousel for skim-friendly depth (screenshot slot)  
8. **Partners** — career centers & pilots (analytics only as light “foundation”)  
9. **CTA** — `/students` + engagement prompts  

Full layout/copy lives in the HTML file.

---

## Slide outline (engineering reference)

1. **Hook** — What we shipped today · OfferAdvisor · students & early-career focus  
2. **BRIDGE clarity** — Tab + Student Plus + marketing alignment  
3. **Landing funnel** — Short hero, `/students`, acronym deferred  
4. **Deep link** — `/app?tab=student`  
5. **BRIDGE tab UX** — Stage chips · expandable “About BRIDGE”  
6. **Features carousel** — 8 cards · 3-up · centered pair on last slide  
7. **Nav polish** — Outside click · Escape · CTA styling  
8. **Analytics foundation** — Landing + app events for iteration  
9. **CTA** — Try it · `/students` student-first entry  

Full visual/copy lives in the HTML file.

---

## Ship copy review checklist (legal / product)

Use before publishing.

- **Performance claims:** Do **not** repeat specific dollar or percentile outcomes in this carousel unless they match **live** marketing/legal-approved copy on the site or in filings. This deck avoids hero dollar stats by design.
- **Regulatory framing:** Describe the product as coaching/education, not personalized investment or legal advice — consistent with Terms/Privacy (see live site).
- **Student messaging:** “Students,” “interns,” “new grads,” and BRIDGE positioning should align with current **[public/home.html](../public/home.html)** and pricing labels (Student Plus, etc.).
- **URLs:** Confirm production domain (`offeradvisor.ai` or actual canonical) and that **`/students`** and **`/app?tab=student`** behave as expected post-deploy.
- **Third parties:** Mention of Clerk/Stripe/analytics should stay high-level unless legal approves naming in social posts.
