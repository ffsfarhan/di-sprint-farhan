import {
  KITCHEN_IDS,
  getSampleOrders,
  isAcceptedAt,
} from './orderLogic.js';

export const STORAGE_KEYS = {
  orders: 'annapoorna.orders.v1',
  mode: 'annapoorna.timeMode.v1',
  simulatedMinutes: 'annapoorna.simulatedMinutes.v1',
};

export const DEFAULT_SIMULATED_MINUTES = 9 * 60 + 45; // 09:45 AM

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readJSON(storage, key, fallback) {
  if (!storage || typeof storage.getItem !== 'function') return fallback;

  try {
    const raw = storage.getItem(key);
    if (raw === null || raw === undefined) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function isValidStoredOrder(order) {
  return Boolean(
    order &&
      typeof order.id === 'string' &&
      order.id.length > 0 &&
      typeof order.officeName === 'string' &&
      order.officeName.trim().length > 0 &&
      KITCHEN_IDS.includes(order.kitchen) &&
      Number.isInteger(order.veg) &&
      order.veg >= 0 &&
      Number.isInteger(order.nonVeg) &&
      order.nonVeg >= 0 &&
      order.veg + order.nonVeg > 0 &&
      Number.isInteger(order.placedAt) &&
      order.placedAt >= 0 &&
      order.placedAt < 24 * 60,
  );
}

/**
 * Validate and normalize a stored order array. The cutoff is re-applied on
 * load, so a tampered "accepted" order at 10:04 is still treated as rejected.
 * Duplicate ids get a unique suffix to avoid React key collisions.
 *
 * Returns null when there is no usable order, which lets the caller fall back
 * to the four sample orders.
 */
export function sanitizeStoredOrders(raw) {
  if (!Array.isArray(raw)) return null;

  const clean = [];
  const usedIds = new Set();

  raw.forEach((order, index) => {
    if (!isValidStoredOrder(order)) return;

    let id = order.id;
    let duplicate = 0;
    while (usedIds.has(id)) {
      duplicate += 1;
      id = `${order.id}-restored-${index}-${duplicate}`;
    }
    usedIds.add(id);

    const accepted = isAcceptedAt(order.placedAt);

    clean.push({
      id,
      officeName: order.officeName.trim().replace(/\s+/g, ' '),
      kitchen: order.kitchen,
      veg: order.veg,
      nonVeg: order.nonVeg,
      placedAt: order.placedAt,
      status: accepted ? 'accepted' : 'rejected',
      reason: accepted ? null : 'After 10:00 AM cutoff',
    });
  });

  return clean.length > 0 ? clean : null;
}

/**
 * Load the order ledger. Corrupt JSON, missing keys, blocked storage and
 * unusable stored records all fall back to the four sample orders.
 */
export function loadOrders(storage) {
  const store = resolveStorage(storage);
  const parsed = readJSON(store, STORAGE_KEYS.orders, null);
  return sanitizeStoredOrders(parsed) ?? getSampleOrders();
}

export function loadTimeMode(storage) {
  const store = resolveStorage(storage);
  return readJSON(store, STORAGE_KEYS.mode, 'live') === 'simulated'
    ? 'simulated'
    : 'live';
}

export function loadSimulatedMinutes(storage) {
  const store = resolveStorage(storage);
  const stored = Number(
    readJSON(store, STORAGE_KEYS.simulatedMinutes, DEFAULT_SIMULATED_MINUTES),
  );

  return Number.isInteger(stored) && stored >= 0 && stored < 24 * 60
    ? stored
    : DEFAULT_SIMULATED_MINUTES;
}
