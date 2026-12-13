# Annapoorna Tiffin Centre — lunch orders and kitchen counts

[![Test and deploy](https://github.com/ffsfarhan/di-sprint-farhan/actions/workflows/deploy.yml/badge.svg)](https://github.com/ffsfarhan/di-sprint-farhan/actions/workflows/deploy.yml)

A small, working web app for a fictional Mysuru tiffin kitchen that cooks 250 lunch
boxes a day for offices across two kitchens.

**Live app:** https://ffsfarhan.github.io/di-sprint-farhan/

The app enforces the 10:00 AM IST order cutoff in code, records late orders with a
transparent timestamp, and gives both kitchens live veg and non-veg totals without
anyone counting WhatsApp messages by hand.

---

## 1. The client problem

Annapoorna Tiffin Centre takes office lunch orders on WhatsApp until 10:00 AM.
Two things go wrong every morning:

- **Late orders are handled inconsistently.** A 10:04 AM message is sometimes
  accepted and sometimes refused, so offices complain and the manager has no clean
  record of what was promised.
- **The kitchen count is manual.** The manager counts the morning's messages by
  hand and phones both kitchens. About **1 day in 20** the count is wrong. On those
  days roughly **15 boxes are short or wasted**, at about **Rs 80 per box**.
  That is the expensive part of the current process.

The brief's numbers:

| Measure | Today |
|---|---:|
| Lunch boxes a day | 250 |
| Days a month with a wrong count | About 1 in 20 |
| Boxes short or wasted on those days | About 15 |
| Cost per wasted box | Rs 80 |

The client does not need another messaging app. It needs one order ledger that
cannot be edited by a late timestamp, and one tally both kitchens can trust.

---

## 2. What I built

A two-view operations tool, built with **Vite + React (JavaScript)** and plain CSS:

### Office order page

- Office name, prep kitchen and veg / non-veg box quantities.
- Kitchen choice can be **Kitchen 1 – Hebbal**, **Kitchen 2 – Saraswathipuram**, or
  **Auto-balance** (the kitchen with fewer accepted boxes today).
- The **10:00 AM cutoff is code, not policy**:
  - `09:58` and `10:00` are accepted.
  - `10:01` onwards is rejected.
- Rejected orders are still written to a separate **Rejected / late orders** table
  with the delivery time and reason, so an office cannot dispute what happened.
  They are **never** counted in any kitchen total.
- A second order from the same office is allowed and clearly labelled
  **Additional #2** — nothing is overwritten or silently merged.
- Validation covers blank names, zero boxes, negative numbers, decimals such as
  `2.5`, non-numeric input and unreasonably large orders.

### Kitchen page

- Live totals for **Kitchen 1 – Hebbal** and **Kitchen 2 – Saraswathipuram**:
  orders, veg, non-veg and total boxes.
- Grand total against the **250-box daily capacity**, with a capacity warning badge
  and notice when accepted orders go over 250.
- Per-kitchen order lists for packing, including additional-order flags.
- A **Print tally** button with a dedicated print stylesheet (A4, no navigation,
  header showing the date and cutoff).

### Demo clock

The header has a compact **Time mode** bar:

- **Live IST** uses the real Asia/Kolkata time, independent of the browser's
  timezone.
- **Simulated** lets an evaluator set `09:45`, `10:00`, `10:04`, or any `HH:MM`
  value.

This exists because a reviewer opening the live link after 10:00 AM must still be
able to test both an accepted and a rejected order. Switching to Live IST returns
the app to the real clock.

### Persistence and sample data

- Orders and time-mode settings are saved in `localStorage`, so the app survives a
  refresh with no backend, login, or external API.
- The four orders from the brief are pre-loaded:
  - Hebbal software office — 40 veg, 20 non-veg — 09:12 — Kitchen 1 — accepted
  - Saraswathipuram bank branch — 15 veg — 09:58 — Kitchen 2 — accepted
  - Law college office — 10 non-veg — 10:04 — Kitchen 2 — rejected
  - Hospital admin — 30 veg — 08:40 — Kitchen 1 — accepted
- **Reset to sample data** restores that exact starting point.

### Automated tests and deployment

- Pure business logic lives in `src/lib/orderLogic.js`, separate from React.
- Vitest covers the cutoff boundary, sample aggregation, rejected-order exclusion,
  awkward input, auto-balance and additional orders.
- `.github/workflows/deploy.yml` runs `npm ci` and `npm test` on every push. The
  deploy job is blocked on the tests and publishes `dist/` to GitHub Pages from
  `main`.

### The sample day, worked out

| Kitchen | Veg | Non-veg | Total |
|---|---:|---:|---:|
| Kitchen 1 – Hebbal (Hebbal + Hospital) | 70 | 20 | 90 |
| Kitchen 2 – Saraswathipuram (Bank branch) | 15 | 0 | 15 |
| **Grand total** | **85** | **20** | **105** |

The Law college order (10 non-veg at 10:04) is excluded. If it were wrongly
included, the grand total would read **115** and Kitchen 2 would read **25 total
boxes** (15 veg, 10 non-veg) — a 10-box overcount, and exactly the kind of error
the kitchen cannot afford.

---

## 3. Before and after impact, with the working shown

### Assumptions (stated plainly)

- **20 office working days per month** (Mon–Fri), as used in the brief's
  arithmetic. The 25-day alternative is shown below.
- **250 boxes per day**, the client's current volume.
- **1 wrong-count day per 20 days**, **15 boxes** short or wasted, **Rs 80** per
  box — all from the client brief.
- **About 25 minutes per morning** spent counting WhatsApp messages and phoning
  both kitchens. This is an estimate, not a number supplied in the brief; it is
  used only for the time-saving line and is labelled as an assumption.
- The saving below is the value of **eliminating the miscount the brief already
  experiences**. It assumes offices use the portal (or staff enter the messages)
  so the kitchen totals are derived from one ledger instead of a hand count.

### A. Direct food waste avoided

One wrong-count day every 20 working days means **1 bad day per month** at 20
working days.

```
Boxes short or wasted per bad day       = 15 boxes
Cost per box                            = Rs 80
Cost of one bad day                     = 15 × 80 = Rs 1,200
Bad days per month (20 ÷ 20)            = 1
Monthly waste avoided                   = 1 × Rs 1,200 = Rs 1,200
Annual waste avoided (× 12)             = Rs 14,400
```

**Rs 1,200 per month, Rs 14,400 per year.**

At 25 working days per month the same 1-in-20 rate gives 1.25 bad days:

```
25 ÷ 20 = 1.25 bad days/month
1.25 × 15 boxes × Rs 80 = Rs 1,500/month
Rs 1,500 × 12 = Rs 18,000/year
```

**At 25 working days: Rs 1,500 per month, Rs 18,000 per year.**

### B. Manager time saved

```
Manual counting and calls per day       = 25 minutes (assumption)
Working days per month                  = 20
Monthly time saved                      = 25 × 20 = 500 minutes
500 ÷ 60                                = 8.3 hours/month
Annual time saved                       = 8.3 × 12 ≈ 100 hours/year
```

**About 8.3 hours per month, or 100 hours per year.** At 25 working days it is
625 minutes = 10.4 hours/month ≈ 125 hours/year.

### C. Cutoff disputes

The app does not put a rupee figure on complaints, because the brief does not give
one. What it does remove is the ambiguity: every order is timestamped, `10:00` is
accepted, `10:01` is rejected, and late orders sit in their own ledger with a
reason. There is no manual judgement left to argue about.

### Before / after summary

| What | Before | After |
|---|---|---|
| Late-order rule | Inconsistent, decided by whoever reads WhatsApp | Code-enforced at 10:00 AM IST |
| Morning kitchen count | Hand count + two phone calls, ~25 min/day | Live veg / non-veg totals per kitchen |
| Wrong counts | About 1 day in 20, ~15 boxes at Rs 80 | Counts derived from one accepted-order ledger |
| Late order record | Buried in a chat | Separate timestamped, excluded ledger |
| Office disputes | “I sent it before 10” with no record | Timestamp and cutoff shown on every order |
| Food waste | Rs 1,200/month at 20 days | Rs 1,200/month avoided |
| Manager time | ~8.3 hours/month counting | ~8.3 hours/month returned |

---

## 4. How to use it

### The live link

1. Open **https://ffsfarhan.github.io/di-sprint-farhan/** in a private browser
   window. No login is needed.
2. The **Office order** view opens with four sample orders already in the ledger.
   The clock controls **new submissions**; the four pre-loaded sample orders stay
   in the ledger as the starting day.
3. To test an accepted order:
   - In the header, choose **Simulated**.
   - Click **9:45 AM** (or set the time input to `09:59`).
   - Enter an office name, leave **Auto-balance** selected, enter veg and non-veg
     boxes, and click **Place order**.
   - The order is accepted, timestamped, and appears immediately in the ledger and
     on the Kitchen tally.
4. To test the cutoff:
   - Click **10:00 AM** and place an order — it is accepted.
   - Click **10:04 AM** (or type `10:01`) and place another — it is rejected with a
     clear message and appears in **Rejected / late orders**.
   - Confirm on the **Kitchen tally** that rejected boxes are not in either kitchen
     or the grand total.
5. To test **Auto-balance**, place an order while Kitchen 2 has fewer boxes; it is
   sent to Kitchen 2. Once that kitchen has more, the next auto order goes to
   Kitchen 1.
6. To test additional orders, place two orders with the same office name. The
   second is labelled **Additional #2**.
7. Open **Kitchen tally**, then **Print tally** to see the clean A4 sheet.
8. **Reset sample data** is available on both views. It restores the four brief
   orders (and does not change the clock setting).

### Run locally

```bash
git clone https://github.com/ffsfarhan/di-sprint-farhan.git
cd di-sprint-farhan
npm install
npm test
npm run dev
```

Vite prints a local URL (normally `http://localhost:5173/di-sprint-farhan/`).
`npm run build` creates `dist/`; `npm run preview` serves it locally.

### Tests

```bash
npm test          # one run, used by CI
npm run test:watch
```

The suite covers:

- cutoff: `09:59` accepted, `10:00` accepted, `10:01` and `10:04` rejected,
  `00:00` accepted and `23:59` rejected;
- sample totals: Kitchen 1 = 70 veg / 20 non-veg / 90 boxes, Kitchen 2 = 15 veg /
  0 non-veg / 15 boxes, grand total 105; the 10:04 order is excluded;
- validation: blank office, zero boxes, negative, decimal notation (`2.5`, `2.0`),
  non-numeric text and blank quantity fields;
- auto-balance: lower-box kitchen, ties, rejected orders ignored;
- multiple orders: case-insensitive additional flag, quantities not merged;
- capacity: 250 is at capacity, 251 is over, and the progress bar caps at 100%;
- storage recovery: corrupt JSON, missing keys, blocked storage, invalid records
  and duplicate ids all resolve safely;
- IST clock conversion and time parsing.

### Deployment

The repository is configured for GitHub Pages with Vite's base path
`/di-sprint-farhan/`. In the repository, open **Settings → Pages** and set
**Source** to **GitHub Actions**. Every push runs the test suite; pushes to
`main` that pass the tests are then built and deployed. The workflow can also be
run manually from the Actions tab.

### Scope note

This is a single-day operations demo backed by `localStorage`; there is no
database, login or server. That is deliberate so the live link works instantly in
a private window with no setup. Before using it with real customer data, add
authentication, a small database and a daily archive (see “Next steps” below).

---

## 5. AI tools used

- **OpenCode with a DeepSeek V4.1 Flash Fast coding agent** was used for
  scaffolding, implementation, test generation, review, and tightening the README.
- **Google Chrome headless** was used locally to check the rendered page and print
  layout.
- **GitHub Actions** runs the automated tests and deploy; no paid tools or paid API
  keys are used.

All business rules are in readable JavaScript (`src/lib/orderLogic.js`) and every
number in this README can be reproduced from the arithmetic shown above.

---

## Repository contents

```
di-sprint-farhan/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── src/
│   ├── lib/
│   │   ├── orderLogic.js
│   │   ├── orderLogic.test.js
│   │   ├── storage.js
│   │   └── storage.test.js
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
├── README.md
├── DEMO_NOTES.md
├── pitch.html
└── pitch.pdf
```

## Next steps with the client

1. Let each office keep a saved kitchen preference and regular order, so repeat
   orders are one tap.
2. Add a manager override with a reason, logged separately, if the owner ever needs
   to accept a genuinely late order.
3. Archive each day's ledger to a database and compare planned versus actual boxes
   so the 1-in-20 estimate can be re-measured from real data.
4. Send a morning tally to both kitchens on WhatsApp at 10:05 AM, generated from
   the same totals.
