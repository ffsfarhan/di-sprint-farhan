/**
 * Pure business logic for Annapoorna Tiffin Centre.
 *
 * This file has no React and no browser dependencies so the cutoff rule,
 * validation and kitchen aggregation can be unit tested on their own.
 */

export const CUTOFF_MINUTES = 10 * 60; // 10:00 AM IST
export const DAILY_CAPACITY = 250; // lunch boxes per day across both kitchens
export const MAX_BOXES_PER_ORDER = DAILY_CAPACITY;

export const KITCHENS = [
  { id: 'kitchen1', name: 'Kitchen 1', area: 'Hebbal', label: 'Kitchen 1 – Hebbal' },
  { id: 'kitchen2', name: 'Kitchen 2', area: 'Saraswathipuram', label: 'Kitchen 2 – Saraswathipuram' },
];

export const KITCHEN_IDS = KITCHENS.map((kitchen) => kitchen.id);

export function getKitchen(id) {
  return KITCHENS.find((kitchen) => kitchen.id === id) ?? null;
}

export function getKitchenLabel(id) {
  return getKitchen(id)?.label ?? 'Unassigned';
}

/**
 * The four orders from the client brief, loaded on first visit and by
 * "Reset to sample data". Returned as a fresh array every time.
 */
export function getSampleOrders() {
  return [
    {
      id: 'sample-hebbal',
      officeName: 'Hebbal software office',
      kitchen: 'kitchen1',
      veg: 40,
      nonVeg: 20,
      placedAt: 9 * 60 + 12, // 09:12
      status: 'accepted',
      reason: null,
    },
    {
      id: 'sample-saraswathipuram',
      officeName: 'Saraswathipuram bank branch',
      kitchen: 'kitchen2',
      veg: 15,
      nonVeg: 0,
      placedAt: 9 * 60 + 58, // 09:58
      status: 'accepted',
      reason: null,
    },
    {
      id: 'sample-law-college',
      officeName: 'Law college office',
      kitchen: 'kitchen2',
      veg: 0,
      nonVeg: 10,
      placedAt: 10 * 60 + 4, // 10:04
      status: 'rejected',
      reason: 'After 10:00 AM cutoff',
    },
    {
      id: 'sample-hospital',
      officeName: 'Hospital admin',
      kitchen: 'kitchen1',
      veg: 30,
      nonVeg: 0,
      placedAt: 8 * 60 + 40, // 08:40
      status: 'accepted',
      reason: null,
    },
  ];
}

/** True at 10:00 exactly; false from 10:01 onwards. */
export function isAcceptedAt(minutes) {
  return Number.isFinite(minutes) && minutes >= 0 && minutes <= CUTOFF_MINUTES;
}

export function normalizeOfficeName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Parse a box quantity from a form field.
 * Blank means zero. Only non-negative whole numbers are allowed; decimal
 * notation such as "2.5" or "2.0" is rejected rather than silently rounded.
 */
export function parseBoxCount(raw) {
  if (raw === null || raw === undefined) {
    return { ok: true, value: 0 };
  }

  const text = String(raw).trim();
  if (text === '') {
    return { ok: true, value: 0 };
  }

  if (text.startsWith('-')) {
    return { ok: false, error: 'Boxes cannot be negative.' };
  }

  if (/^\d+\.\d+$/.test(text)) {
    return { ok: false, error: 'Boxes must be a whole number, not a decimal.' };
  }

  if (!/^\d+$/.test(text)) {
    return { ok: false, error: 'Enter a whole number of boxes.' };
  }

  const value = Number(text);
  if (!Number.isSafeInteger(value)) {
    return { ok: false, error: 'Enter a whole number of boxes.' };
  }
  if (value > MAX_BOXES_PER_ORDER) {
    return { ok: false, error: `Maximum ${MAX_BOXES_PER_ORDER} boxes per order.` };
  }

  return { ok: true, value };
}

/**
 * Validate the whole order form. Empty veg/non-veg fields count as zero,
 * but the combined order must contain at least one box.
 */
export function validateOrderInput({ officeName, veg, nonVeg } = {}) {
  const errors = {};
  const cleanName = typeof officeName === 'string' ? officeName.trim().replace(/\s+/g, ' ') : '';

  if (!cleanName) {
    errors.officeName = 'Enter the office name.';
  } else if (cleanName.length > 80) {
    errors.officeName = 'Keep the office name under 80 characters.';
  }

  const vegResult = parseBoxCount(veg);
  const nonVegResult = parseBoxCount(nonVeg);

  if (!vegResult.ok) errors.veg = vegResult.error;
  if (!nonVegResult.ok) errors.nonVeg = nonVegResult.error;

  if (vegResult.ok && nonVegResult.ok && vegResult.value + nonVegResult.value === 0) {
    errors.form = 'Add at least one veg or non-veg box.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values: {
      officeName: cleanName,
      veg: vegResult.ok ? vegResult.value : null,
      nonVeg: nonVegResult.ok ? nonVegResult.value : null,
    },
  };
}

function emptyKitchenTotal() {
  return { orders: 0, veg: 0, nonVeg: 0, total: 0 };
}

/** Progress-bar width capped at 100, even when the day goes over capacity. */
export function getCapacityPercent(total) {
  const numeric = Number(total);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.min(100, (numeric / DAILY_CAPACITY) * 100);
}

/**
 * Aggregate accepted orders only. Rejected/late orders are never counted.
 */
export function computeTotals(orders = []) {
  const totals = {
    kitchen1: emptyKitchenTotal(),
    kitchen2: emptyKitchenTotal(),
    grand: emptyKitchenTotal(),
    capacity: DAILY_CAPACITY,
    remaining: DAILY_CAPACITY,
    utilization: 0,
    isOverCapacity: false,
    isAtCapacity: false,
  };

  for (const order of orders) {
    if (!order || order.status !== 'accepted') continue;
    const bucket = totals[order.kitchen];
    if (!bucket) continue;

    const veg = Number(order.veg) || 0;
    const nonVeg = Number(order.nonVeg) || 0;

    bucket.orders += 1;
    bucket.veg += veg;
    bucket.nonVeg += nonVeg;
    bucket.total += veg + nonVeg;

    totals.grand.orders += 1;
    totals.grand.veg += veg;
    totals.grand.nonVeg += nonVeg;
    totals.grand.total += veg + nonVeg;
  }

  totals.remaining = DAILY_CAPACITY - totals.grand.total;
  totals.utilization = totals.grand.total / DAILY_CAPACITY;
  totals.isOverCapacity = totals.grand.total > DAILY_CAPACITY;
  totals.isAtCapacity = totals.grand.total === DAILY_CAPACITY;

  return totals;
}

/**
 * Auto-balance sends the order to whichever kitchen currently has fewer
 * accepted boxes. A tie goes to Kitchen 1.
 */
export function autoAssignKitchen(orders = []) {
  const totals = computeTotals(orders);
  return totals.kitchen1.total <= totals.kitchen2.total ? 'kitchen1' : 'kitchen2';
}

function makeOrderId() {
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Build a complete, timestamped order. Validation is repeated here so this
 * function cannot create a malformed record even if called outside the form.
 *
 * A late order is still recorded (for the transparent audit trail) but gets
 * status "rejected", which keeps it out of computeTotals().
 */
export function createOrder({
  officeName,
  veg,
  nonVeg,
  kitchenChoice = 'auto',
  placedAt,
  orders = [],
  id,
} = {}) {
  const validation = validateOrderInput({ officeName, veg, nonVeg });

  if (!validation.isValid) {
    const error = new Error('Invalid order details.');
    error.validation = validation;
    throw error;
  }

  if (!Number.isInteger(placedAt) || placedAt < 0 || placedAt >= 24 * 60) {
    throw new Error('Order time must be a whole minute between 00:00 and 23:59.');
  }

  const kitchen =
    kitchenChoice === 'auto' ? autoAssignKitchen(orders) : kitchenChoice;

  if (!KITCHEN_IDS.includes(kitchen)) {
    throw new Error('Choose Kitchen 1, Kitchen 2 or Auto-balance.');
  }

  const accepted = isAcceptedAt(placedAt);

  return {
    id: id || makeOrderId(),
    officeName: validation.values.officeName,
    kitchen,
    veg: validation.values.veg,
    nonVeg: validation.values.nonVeg,
    placedAt,
    status: accepted ? 'accepted' : 'rejected',
    reason: accepted ? null : 'After 10:00 AM cutoff',
  };
}

/**
 * Add a per-office sequence number to accepted orders. The first order from
 * an office is normal; later ones are clearly marked as additional orders
 * instead of overwriting anything.
 */
export function annotateOrders(orders = []) {
  const counts = new Map();
  const sequences = new Map();

  const chronological = orders
    .map((order, index) => ({ order, index }))
    .filter(({ order }) => order && order.status === 'accepted')
    .sort(
      (a, b) =>
        a.order.placedAt - b.order.placedAt || a.index - b.index,
    );

  for (const { order } of chronological) {
    const key = normalizeOfficeName(order.officeName);
    const next = (counts.get(key) || 0) + 1;
    counts.set(key, next);
    sequences.set(order.id, next);
  }

  return orders.map((order) => {
    const sequence =
      order && order.status === 'accepted' ? sequences.get(order.id) ?? 1 : null;

    return {
      ...order,
      officeSequence: sequence,
      isAdditional: Boolean(sequence && sequence > 1),
    };
  });
}

export function formatTime24(minutes) {
  const safe = Math.max(0, Math.min(24 * 60 - 1, Math.round(Number(minutes) || 0)));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function formatTime12(minutes) {
  const safe = Math.max(0, Math.min(24 * 60 - 1, Math.round(Number(minutes) || 0)));
  const hours24 = Math.floor(safe / 60);
  const mins = safe % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

/** Parse "HH:MM" from a time input into minutes since midnight. */
export function parseTimeToMinutes(value) {
  if (typeof value !== 'string') return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  return hours * 60 + minutes;
}

/** Current time in Asia/Kolkata, independent of the browser's local zone. */
export function getISTMinutes(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  let hours = 0;
  let minutes = 0;

  for (const part of parts) {
    if (part.type === 'hour') hours = Number(part.value);
    if (part.type === 'minute') minutes = Number(part.value);
  }

  return (hours % 24) * 60 + minutes;
}

/** Readable date in IST, e.g. "Sat, 12 Dec 2026". */
export function formatDateIST(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
