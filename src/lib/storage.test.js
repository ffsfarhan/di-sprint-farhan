import { describe, expect, it } from 'vitest';
import { computeTotals } from './orderLogic.js';
import {
  DEFAULT_SIMULATED_MINUTES,
  STORAGE_KEYS,
  loadOrders,
  loadSimulatedMinutes,
  loadTimeMode,
  sanitizeStoredOrders,
} from './storage.js';

function createStorage(values = {}) {
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(values, key)
        ? values[key]
        : null;
    },
  };
}

function sampleIds(orders) {
  return orders.map((order) => order.id);
}

describe('order storage recovery', () => {
  it('falls back to the four sample orders when keys are missing', () => {
    const orders = loadOrders(createStorage());

    expect(orders).toHaveLength(4);
    expect(sampleIds(orders)).toEqual([
      'sample-hebbal',
      'sample-saraswathipuram',
      'sample-law-college',
      'sample-hospital',
    ]);
    expect(computeTotals(orders).grand.total).toBe(105);
  });

  it('falls back to sample orders when the stored JSON is corrupted', () => {
    const orders = loadOrders(
      createStorage({ [STORAGE_KEYS.orders]: '{"broken":' }),
    );

    expect(orders).toHaveLength(4);
    expect(computeTotals(orders).grand.total).toBe(105);
  });

  it('falls back when the stored value is valid JSON but not an order array', () => {
    for (const value of ['{}', '"orders"', 'null', '42']) {
      const orders = loadOrders(createStorage({ [STORAGE_KEYS.orders]: value }));
      expect(orders).toHaveLength(4);
    }
  });

  it('falls back when the stored order array is empty or all invalid', () => {
    expect(
      loadOrders(createStorage({ [STORAGE_KEYS.orders]: '[]' })),
    ).toHaveLength(4);

    const invalid = JSON.stringify([
      { id: '', officeName: 'No id', kitchen: 'kitchen1', veg: 1, nonVeg: 0, placedAt: 500 },
      { id: 'bad-kitchen', officeName: 'Bad kitchen', kitchen: 'kitchen9', veg: 1, nonVeg: 0, placedAt: 500 },
      { id: 'negative', officeName: 'Negative', kitchen: 'kitchen1', veg: -2, nonVeg: 0, placedAt: 500 },
      { id: 'outside-time', officeName: 'Outside time', kitchen: 'kitchen1', veg: 1, nonVeg: 0, placedAt: 1440 },
    ]);

    expect(
      loadOrders(createStorage({ [STORAGE_KEYS.orders]: invalid })),
    ).toHaveLength(4);
  });

  it('survives storage access throwing (for example, blocked localStorage)', () => {
    const blocked = {
      getItem() {
        throw new Error('Storage is blocked');
      },
    };

    expect(() => loadOrders(blocked)).not.toThrow();
    expect(loadOrders(blocked)).toHaveLength(4);
    expect(loadOrders(null)).toHaveLength(4);
  });

  it('keeps valid stored orders, re-applies the cutoff and repairs duplicate ids', () => {
    const stored = JSON.stringify([
      {
        id: 'stored-a',
        officeName: '  Stored   Office ',
        kitchen: 'kitchen1',
        veg: 10,
        nonVeg: 0,
        placedAt: 570,
        status: 'accepted',
      },
      {
        id: 'stored-a',
        officeName: 'Second stored office',
        kitchen: 'kitchen2',
        veg: 0,
        nonVeg: 5,
        placedAt: 580,
        status: 'rejected',
      },
      {
        id: 'stored-late',
        officeName: 'Stored late office',
        kitchen: 'kitchen2',
        veg: 0,
        nonVeg: 10,
        placedAt: 604,
        status: 'accepted',
        reason: null,
      },
      {
        id: 'stored-invalid',
        officeName: 'Dropped office',
        kitchen: 'kitchen9',
        veg: 1,
        nonVeg: 0,
        placedAt: 500,
      },
    ]);

    const orders = loadOrders(createStorage({ [STORAGE_KEYS.orders]: stored }));
    const ids = sampleIds(orders);

    expect(orders).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain('stored-invalid');

    expect(orders[0]).toMatchObject({
      officeName: 'Stored Office',
      status: 'accepted',
      reason: null,
    });
    expect(orders[1].status).toBe('accepted');
    expect(orders[2]).toMatchObject({
      id: 'stored-late',
      status: 'rejected',
      reason: 'After 10:00 AM cutoff',
    });

    expect(computeTotals(orders)).toMatchObject({
      grand: { orders: 2, veg: 10, nonVeg: 5, total: 15 },
    });
  });

  it('returns null from the sanitizer when nothing usable remains', () => {
    expect(sanitizeStoredOrders({})).toBeNull();
    expect(sanitizeStoredOrders([])).toBeNull();
    expect(sanitizeStoredOrders([{ id: 'bad' }])).toBeNull();
  });
});

describe('time-setting storage recovery', () => {
  it('loads a valid simulated mode and defaults to live otherwise', () => {
    expect(
      loadTimeMode(createStorage({ [STORAGE_KEYS.mode]: '"simulated"' })),
    ).toBe('simulated');
    expect(
      loadTimeMode(createStorage({ [STORAGE_KEYS.mode]: '"live"' })),
    ).toBe('live');
    expect(
      loadTimeMode(createStorage({ [STORAGE_KEYS.mode]: '{broken' })),
    ).toBe('live');
    expect(loadTimeMode(createStorage())).toBe('live');
  });

  it('loads a valid simulated minute and defaults invalid values to 09:45', () => {
    expect(
      loadSimulatedMinutes(
        createStorage({ [STORAGE_KEYS.simulatedMinutes]: '604' }),
      ),
    ).toBe(604);
    expect(
      loadSimulatedMinutes(
        createStorage({ [STORAGE_KEYS.simulatedMinutes]: '0' }),
      ),
    ).toBe(0);
    expect(
      loadSimulatedMinutes(
        createStorage({ [STORAGE_KEYS.simulatedMinutes]: '1439' }),
      ),
    ).toBe(1439);

    for (const invalid of ['1440', '-1', '2.5', '"10:04"', 'not-json']) {
      expect(
        loadSimulatedMinutes(
          createStorage({ [STORAGE_KEYS.simulatedMinutes]: invalid }),
        ),
      ).toBe(DEFAULT_SIMULATED_MINUTES);
    }
  });
});
