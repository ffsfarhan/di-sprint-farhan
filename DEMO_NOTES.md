# Demo notes

Internal preparation for the Loom recording and the 15 December demo. This file is
not part of the client-facing app.

## Five-minute Loom outline

Aim for 4:45–5:00. Speak to Ramesh, the owner, not to a developer.

| Time | Show | Say |
|---|---|---|
| 0:00–0:30 | Title / office order page | “Annapoorna takes 250 lunch orders a day across two kitchens. The count is still done by hand from WhatsApp, and the 10:00 AM cutoff is a judgement call.” |
| 0:30–1:15 | Header time mode + order form | “This is the office order page. The clock in the top right is the demo clock. Live IST is the real time; Simulated lets us test the cutoff at any time.” |
| 1:15–2:15 | Place an accepted order at 9:45 | Set Simulated → 9:45 AM, enter an office, leave Auto-balance on, add veg and non-veg boxes, place the order. Point out the confirmation, the assigned kitchen and the extra-order flag. |
| 2:15–3:00 | Place a late order at 10:04 | Set 10:04 AM, place another order. Point out the rejection message and the timestamped late-order ledger. “It is recorded, but it is not in any kitchen total.” |
| 3:00–3:45 | Kitchen tally + print | Switch to Kitchen tally. Show the three totals, the 250 capacity bar, the late-order exclusion note, and click Print tally. |
| 3:45–4:30 | Value numbers | “One bad day in twenty costs 15 boxes × Rs 80 = Rs 1,200. That is Rs 14,400 a year. The manual count and calls take about 25 minutes a day, so 8.3 hours a month — about 100 hours a year.” |
| 4:30–5:00 | README / close | “The 10:00 rule and every total are tested in code, and GitHub Actions deploys only when the tests pass. The README shows the full arithmetic.” |

Before recording:

- use a fresh private window so the sample data is untouched;
- set Simulated → 09:45 and reset the sample data;
- test the microphone and record at 1080p;
- open the live link and the repository in separate tabs;
- keep the video under 5 minutes and set sharing to “anyone with the link”.

## Submission checklist

- [ ] Live app: https://ffsfarhan.github.io/di-sprint-farhan/
- [ ] Public repository: https://github.com/ffsfarhan/di-sprint-farhan
- [ ] README.md, pitch.pdf, source code, tests and workflow in the repo
- [ ] Loom link (public) and its transcript copied
- [ ] Form submitted before Sunday 13 December, 7:00 PM IST
- [ ] Live link opened in a private window to confirm it works signed out

## Safe live changes for demo day

The app was built so the business rules are easy to change in front of the
examiner. Pick one, run `npm test`, and show the result.

### 1. Move the cutoff to 10:30 AM (lowest risk)

`src/lib/orderLogic.js`:

```js
export const CUTOFF_MINUTES = 10 * 60 + 30;
```

Update the boundary tests in `src/lib/orderLogic.test.js` (`10:30` accepted,
`10:31` rejected), and add `630` to the quick chips in `src/App.jsx` if you want it
on screen. The form, ledger and kitchen tally all follow the constant.

### 2. Change the daily capacity to 300 boxes

`src/lib/orderLogic.js`:

```js
export const DAILY_CAPACITY = 300;
```

Update the two capacity tests (300 is at capacity, 301 is over) and the hard-coded
copy in the README/pitch only if you are showing those documents live. The
capacity warning and percentage follow the constant.

### 3. Add a third kitchen

Add an entry to `KITCHENS` in `src/lib/orderLogic.js`:

```js
{ id: 'kitchen3', name: 'Kitchen 3', area: 'Vijayanagar', label: 'Kitchen 3 – Vijayanagar' },
```

The kitchen radio buttons, auto-balance calculation, per-kitchen tables, totals and
print sheet are all generated from that array. The summary stat grid uses
`repeat(3, ...)`; adjust that to `repeat(4, ...)` in `src/styles.css` if you want all
four cards on one row.

### 4. Add an order note field

Add `note` to the order object in `createOrder()`, a textarea in the office form,
and a column in the accepted-orders table. Keep validation in `orderLogic.js` so
the new field is covered by the same tests.

## What to say if asked how it works

- `src/lib/orderLogic.js` is the whole business rules engine: cutoff, validation,
  aggregation, auto-balance, additional-order sequencing and IST time.
- The app is a single React component with two views; state is persisted in
  `localStorage` under versioned keys.
- Rejected orders are stored with `status: 'rejected'`; `computeTotals()` filters
  on `status === 'accepted'`, which is why late boxes cannot leak into a kitchen
  total.
- The 10:00 boundary is tested explicitly (`isAcceptedAt(600) === true`,
  `isAcceptedAt(601) === false`), not just described in the UI.
- The workflow runs the tests before the build, and the deploy job `needs: test`.
