import { describe, expect, it } from 'vitest';
import {
  CUTOFF_MINUTES,
  DAILY_CAPACITY,
  annotateOrders,
  autoAssignKitchen,
  computeTotals,
  createOrder,
  formatTime12,
  formatTime24,
  getCapacityPercent,
  getISTMinutes,
  getSampleOrders,
  isAcceptedAt,
  parseTimeToMinutes,
  validateOrderInput,
} from './orderLogic.js';

describe('10:00 AM cutoff', () => {
  it('accepts 09:58 and 09:59', () => {
    expect(isAcceptedAt(9 * 60 + 58)).toBe(true);
    expect(isAcceptedAt(9 * 60 + 59)).toBe(true);
  });

  it('accepts 10:00 exactly', () => {
    expect(CUTOFF_MINUTES).toBe(600);
    expect(isAcceptedAt(600)).toBe(true);
  });

  it('rejects 10:01', () => {
    expect(isAcceptedAt(601)).toBe(false);
  });

  it('rejects 10:04', () => {
    expect(isAcceptedAt(604)).toBe(false);
  });

  it('accepts the start of the day and rejects the end of the day', () => {
    expect(isAcceptedAt(0)).toBe(true);
    expect(isAcceptedAt(23 * 60 + 59)).toBe(false);
  });

  it('builds a timestamped rejected order after 10:00 and keeps it out of totals', () => {
    const orders = getSampleOrders();
    const lateOrder = createOrder({
      officeName: 'New late office',
      veg: 5,
      nonVeg: 5,
      kitchenChoice: 'kitchen2',
      placedAt: 604,
      orders,
      id: 'late-test',
    });

    expect(lateOrder.status).toBe('rejected');
    expect(lateOrder.reason).toBe('After 10:00 AM cutoff');
    expect(lateOrder.placedAt).toBe(604);
    expect(computeTotals([...orders, lateOrder]).grand.total).toBe(105);

    const logged = annotateOrders([...orders, lateOrder]).find(
      (order) => order.id === 'late-test',
    );
    expect(logged).toMatchObject({
      status: 'rejected',
      reason: 'After 10:00 AM cutoff',
      placedAt: 604,
    });
  });

  it('keeps rejected orders out of every total even when they are the only orders', () => {
    const rejectedOnly = [
      {
        id: 'rejected-only',
        officeName: 'Late office',
        kitchen: 'kitchen2',
        veg: 20,
        nonVeg: 5,
        placedAt: 604,
        status: 'rejected',
        reason: 'After 10:00 AM cutoff',
      },
    ];

    const totals = computeTotals(rejectedOnly);

    expect(totals.kitchen1).toEqual({
      orders: 0,
      veg: 0,
      nonVeg: 0,
      total: 0,
    });
    expect(totals.kitchen2).toEqual({
      orders: 0,
      veg: 0,
      nonVeg: 0,
      total: 0,
    });
    expect(totals.grand).toEqual({
      orders: 0,
      veg: 0,
      nonVeg: 0,
      total: 0,
    });
  });

  it('builds an accepted order at exactly 10:00', () => {
    const order = createOrder({
      officeName: 'Boundary office',
      veg: 2,
      nonVeg: 0,
      kitchenChoice: 'kitchen1',
      placedAt: 600,
      orders: [],
      id: 'boundary-test',
    });

    expect(order.status).toBe('accepted');
    expect(order.reason).toBeNull();
  });
});

describe('sample dataset aggregation', () => {
  const orders = getSampleOrders();
  const totals = computeTotals(orders);

  it('contains the four orders from the client brief', () => {
    expect(orders).toHaveLength(4);
    expect(orders.map((order) => order.officeName)).toEqual([
      'Hebbal software office',
      'Saraswathipuram bank branch',
      'Law college office',
      'Hospital admin',
    ]);
  });

  it('totals Kitchen 1 at 70 veg, 20 non-veg and 90 boxes', () => {
    expect(totals.kitchen1).toEqual({
      orders: 2,
      veg: 70,
      nonVeg: 20,
      total: 90,
    });
  });

  it('totals Kitchen 2 at 15 veg, 0 non-veg and 15 boxes', () => {
    expect(totals.kitchen2).toEqual({
      orders: 1,
      veg: 15,
      nonVeg: 0,
      total: 15,
    });
  });

  it('gives a grand total of 105 boxes', () => {
    expect(totals.grand).toEqual({
      orders: 3,
      veg: 85,
      nonVeg: 20,
      total: 105,
    });
    expect(totals.remaining).toBe(145);
    expect(totals.utilization).toBeCloseTo(0.42);
    expect(totals.isOverCapacity).toBe(false);
  });

  it('excludes the 10:04 Law college office order from every total', () => {
    const lawCollege = orders.find(
      (order) => order.officeName === 'Law college office',
    );

    expect(lawCollege.status).toBe('rejected');
    expect(lawCollege.placedAt).toBe(604);
    expect(lawCollege.nonVeg).toBe(10);

    // 105, not 115: the rejected 10 non-veg boxes are nowhere in the totals.
    expect(totals.grand.total).toBe(105);
    expect(totals.kitchen2.nonVeg).toBe(0);
    expect(totals.kitchen2.total).toBe(15);
    expect(totals.grand.orders).toBe(3);
  });
});

describe('awkward order input', () => {
  it('rejects a blank office name', () => {
    const result = validateOrderInput({
      officeName: '   ',
      veg: '10',
      nonVeg: '0',
    });

    expect(result.isValid).toBe(false);
    expect(result.errors.officeName).toMatch(/office name/i);
  });

  it('rejects an order with zero total boxes', () => {
    for (const [veg, nonVeg] of [
      ['0', '0'],
      ['', ''],
      ['', '0'],
      ['0', ''],
    ]) {
      const result = validateOrderInput({
        officeName: 'Empty office',
        veg,
        nonVeg,
      });

      expect(result.isValid).toBe(false);
      expect(result.errors.form).toMatch(/at least one/i);
    }
  });

  it('rejects negative quantities', () => {
    const result = validateOrderInput({
      officeName: 'Negative office',
      veg: '-1',
      nonVeg: '0',
    });

    expect(result.isValid).toBe(false);
    expect(result.errors.veg).toMatch(/negative/i);
  });

  it('rejects decimal quantities such as 2.5 and 2.0', () => {
    for (const quantity of ['2.5', '2.0']) {
      const result = validateOrderInput({
        officeName: 'Decimal office',
        veg: quantity,
        nonVeg: '1',
      });

      expect(result.isValid).toBe(false);
      expect(result.errors.veg).toMatch(/whole number/i);
    }
  });

  it('rejects non-numeric quantities', () => {
    const result = validateOrderInput({
      officeName: 'Text office',
      veg: 'abc',
      nonVeg: '0',
    });

    expect(result.isValid).toBe(false);
    expect(result.errors.veg).toBeTruthy();
  });

  it('accepts a normal order and trims the office name', () => {
    const result = validateOrderInput({
      officeName: '  Hebbal software office  ',
      veg: '40',
      nonVeg: '20',
    });

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      officeName: 'Hebbal software office',
      veg: 40,
      nonVeg: 20,
    });
  });

  it('treats blank quantity fields as zero but still allows one-box orders', () => {
    const result = validateOrderInput({
      officeName: 'Veg only office',
      veg: '',
      nonVeg: '1',
    });

    expect(result.isValid).toBe(true);
    expect(result.values.veg).toBe(0);
    expect(result.values.nonVeg).toBe(1);
  });

  it('refuses to build an order from invalid input', () => {
    expect(() =>
      createOrder({
        officeName: '',
        veg: '5',
        nonVeg: '0',
        placedAt: 570,
        orders: [],
      }),
    ).toThrow(/invalid order/i);
  });
});

describe('auto-balance kitchen assignment', () => {
  it('starts with Kitchen 1 on an empty day', () => {
    expect(autoAssignKitchen([])).toBe('kitchen1');
  });

  it('sends to Kitchen 2 when it has fewer boxes than Kitchen 1', () => {
    expect(autoAssignKitchen(getSampleOrders())).toBe('kitchen2');
  });

  it('sends to Kitchen 1 when Kitchen 2 has fewer boxes', () => {
    const orders = [
      { status: 'accepted', kitchen: 'kitchen1', veg: 10, nonVeg: 0 },
      { status: 'accepted', kitchen: 'kitchen2', veg: 30, nonVeg: 0 },
    ];

    expect(autoAssignKitchen(orders)).toBe('kitchen1');
  });

  it('breaks ties in favour of Kitchen 1', () => {
    const orders = [
      { status: 'accepted', kitchen: 'kitchen1', veg: 20, nonVeg: 0 },
      { status: 'accepted', kitchen: 'kitchen2', veg: 20, nonVeg: 0 },
    ];

    expect(autoAssignKitchen(orders)).toBe('kitchen1');
  });

  it('ignores rejected orders when balancing', () => {
    const orders = getSampleOrders();
    const rejectedKitchen1 = {
      status: 'rejected',
      kitchen: 'kitchen1',
      veg: 200,
      nonVeg: 0,
    };

    expect(autoAssignKitchen([...orders, rejectedKitchen1])).toBe('kitchen2');
  });

  it('assigns a new auto-balanced order to Kitchen 2 for the sample day', () => {
    const order = createOrder({
      officeName: 'Auto office',
      veg: 10,
      nonVeg: 0,
      kitchenChoice: 'auto',
      placedAt: 570,
      orders: getSampleOrders(),
      id: 'auto-test',
    });

    expect(order.kitchen).toBe('kitchen2');
  });
});

describe('multiple orders from one office', () => {
  it('flags the second accepted order as an additional order', () => {
    const sample = getSampleOrders();
    const secondHebbal = createOrder({
      officeName: 'hebbal software office',
      veg: 5,
      nonVeg: 0,
      kitchenChoice: 'kitchen1',
      placedAt: 9 * 60 + 30,
      orders: sample,
      id: 'second-hebbal',
    });

    const annotated = annotateOrders([...sample, secondHebbal]);
    const original = annotated.find((order) => order.id === 'sample-hebbal');
    const additional = annotated.find((order) => order.id === 'second-hebbal');

    expect(original.officeSequence).toBe(1);
    expect(original.isAdditional).toBe(false);
    expect(additional.officeSequence).toBe(2);
    expect(additional.isAdditional).toBe(true);
    expect(
      annotated.filter(
        (order) => order.officeName.toLowerCase() === 'hebbal software office',
      ),
    ).toHaveLength(2);
  });

  it('does not merge the quantities of repeat orders', () => {
    const sample = getSampleOrders();
    const secondHebbal = {
      id: 'second-hebbal-2',
      officeName: 'Hebbal software office',
      kitchen: 'kitchen1',
      veg: 5,
      nonVeg: 0,
      placedAt: 570,
      status: 'accepted',
      reason: null,
    };

    const totals = computeTotals([...sample, secondHebbal]);

    expect(totals.kitchen1.orders).toBe(3);
    expect(totals.kitchen1.total).toBe(95);
    expect(totals.grand.orders).toBe(4);
  });
});

describe('capacity', () => {
  it('reports an over-capacity day without hiding the accepted total', () => {
    const orders = [
      {
        status: 'accepted',
        kitchen: 'kitchen1',
        veg: 250,
        nonVeg: 0,
      },
      {
        status: 'accepted',
        kitchen: 'kitchen2',
        veg: 0,
        nonVeg: 1,
      },
    ];

    const totals = computeTotals(orders);

    expect(totals.grand.total).toBe(251);
    expect(totals.capacity).toBe(DAILY_CAPACITY);
    expect(totals.isOverCapacity).toBe(true);
    expect(totals.remaining).toBe(-1);
  });

  it('flags exactly 250 boxes as at capacity, not over', () => {
    const totals = computeTotals([
      { status: 'accepted', kitchen: 'kitchen1', veg: 250, nonVeg: 0 },
    ]);

    expect(totals.isAtCapacity).toBe(true);
    expect(totals.isOverCapacity).toBe(false);
    expect(totals.remaining).toBe(0);
  });

  it('caps the progress-bar width at 100 percent over capacity', () => {
    expect(getCapacityPercent(0)).toBe(0);
    expect(getCapacityPercent(105)).toBe(42);
    expect(getCapacityPercent(250)).toBe(100);
    expect(getCapacityPercent(251)).toBe(100);
    expect(getCapacityPercent(5000)).toBe(100);
    expect(getCapacityPercent(-5)).toBe(0);
    expect(getCapacityPercent(Number.NaN)).toBe(0);
  });
});

describe('time helpers', () => {
  it('parses HH:MM', () => {
    expect(parseTimeToMinutes('09:45')).toBe(585);
    expect(parseTimeToMinutes('10:00')).toBe(600);
    expect(parseTimeToMinutes('10:04')).toBe(604);
    expect(parseTimeToMinutes('24:00')).toBeNull();
    expect(parseTimeToMinutes('10:60')).toBeNull();
    expect(parseTimeToMinutes('ten')).toBeNull();
  });

  it('formats times consistently', () => {
    expect(formatTime24(604)).toBe('10:04');
    expect(formatTime12(604)).toBe('10:04 AM');
    expect(formatTime12(600)).toBe('10:00 AM');
    expect(formatTime12(0)).toBe('12:00 AM');
  });

  it('reads IST time regardless of the machine timezone', () => {
    expect(getISTMinutes(new Date('2026-12-12T04:30:00Z'))).toBe(600);
    expect(getISTMinutes(new Date('2026-12-12T04:31:00Z'))).toBe(601);
    expect(getISTMinutes(new Date('2026-12-12T04:29:00Z'))).toBe(599);
  });
});
