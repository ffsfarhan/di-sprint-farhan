import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DAILY_CAPACITY,
  KITCHENS,
  annotateOrders,
  autoAssignKitchen,
  computeTotals,
  createOrder,
  formatDateIST,
  formatTime12,
  formatTime24,
  getCapacityPercent,
  getISTMinutes,
  getKitchenLabel,
  getSampleOrders,
  isAcceptedAt,
  parseTimeToMinutes,
  validateOrderInput,
} from './lib/orderLogic.js';
import {
  STORAGE_KEYS,
  loadOrders,
  loadSimulatedMinutes,
  loadTimeMode,
} from './lib/storage.js';

const EMPTY_FORM = {
  officeName: '',
  kitchenChoice: 'auto',
  veg: '',
  nonVeg: '',
};

function getInitialView() {
  if (typeof window === 'undefined') return 'order';
  return window.location.hash === '#kitchen' ? 'kitchen' : 'order';
}

function orderCountLabel(count) {
  return `${count} ${count === 1 ? 'order' : 'orders'}`;
}

function getCapacityFillColor(utilization) {
  if (utilization >= 0.9) return '#ef4444';
  if (utilization >= 0.7) return '#f59e0b';
  return '#22c55e';
}

function getDraftBoxes(value) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : 0;
}

function TimePanel({ mode, simMinutes, effectiveMinutes, onModeChange, onPickTime }) {
  return (
    <div className="time-panel" aria-label="Time mode and demo clock">
      <div className="time-block">
        <span className="time-label">Time mode</span>
        <div className="segmented" role="group" aria-label="Choose time source">
          <button
            type="button"
            className={mode === 'live' ? 'is-active' : ''}
            aria-pressed={mode === 'live'}
            onClick={() => onModeChange('live')}
          >
            Live IST
          </button>
          <button
            type="button"
            className={mode === 'simulated' ? 'is-active' : ''}
            aria-pressed={mode === 'simulated'}
            onClick={() => onModeChange('simulated')}
          >
            Simulated
          </button>
        </div>
      </div>

      <div className="time-block">
        <span className="time-label">Clock</span>
        <span className="clock-readout">
          {formatTime12(effectiveMinutes)}
          <span className="clock-zone">IST</span>
        </span>
      </div>

      <div className="time-block time-block--sim">
        <label className="time-label" htmlFor="simulated-time">
          Test cutoff
        </label>
        <div className="quick-times">
          {[585, 600, 604].map((minutes) => (
            <button
              key={minutes}
              type="button"
              className="chip"
              aria-label={`Simulate ${formatTime12(minutes)}`}
              onClick={() => onPickTime(minutes)}
            >
              {formatTime12(minutes)}
            </button>
          ))}
          <input
            id="simulated-time"
            className="time-input"
            type="time"
            value={formatTime24(simMinutes)}
            aria-label="Simulated time in IST"
            onChange={(event) => {
              const parsed = parseTimeToMinutes(event.target.value);
              if (parsed !== null) onPickTime(parsed);
            }}
          />
        </div>
      </div>
    </div>
  );
}

function App() {
  const [orders, setOrders] = useState(loadOrders);
  const [mode, setMode] = useState(loadTimeMode);
  const [simMinutes, setSimMinutes] = useState(loadSimulatedMinutes);
  const [liveMinutes, setLiveMinutes] = useState(() => getISTMinutes());
  const [view, setView] = useState(getInitialView);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [feedback, setFeedback] = useState(null);
  const officeInputRef = useRef(null);

  useEffect(() => {
    const tick = () => setLiveMinutes(getISTMinutes());
    tick();
    const timer = window.setInterval(tick, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
      window.localStorage.setItem(STORAGE_KEYS.mode, JSON.stringify(mode));
      window.localStorage.setItem(
        STORAGE_KEYS.simulatedMinutes,
        JSON.stringify(simMinutes),
      );
    } catch {
      // The app still works in-memory if storage is blocked (e.g. strict
      // private browsing); persistence is a convenience, not a dependency.
    }
  }, [orders, mode, simMinutes]);

  useEffect(() => {
    const syncFromHash = () => {
      setView(window.location.hash === '#kitchen' ? 'kitchen' : 'order');
    };
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  const effectiveMinutes = mode === 'simulated' ? simMinutes : liveMinutes;
  const cutoffOpen = isAcceptedAt(effectiveMinutes);
  const dateLabel = formatDateIST();

  const totals = useMemo(() => computeTotals(orders), [orders]);
  const annotatedOrders = useMemo(() => annotateOrders(orders), [orders]);

  const acceptedOrders = useMemo(
    () =>
      annotatedOrders
        .filter((order) => order.status === 'accepted')
        .sort((a, b) => b.placedAt - a.placedAt),
    [annotatedOrders],
  );

  const rejectedOrders = useMemo(
    () =>
      annotatedOrders
        .filter((order) => order.status === 'rejected')
        .sort((a, b) => b.placedAt - a.placedAt),
    [annotatedOrders],
  );

  const acceptedByKitchen = useMemo(
    () =>
      Object.fromEntries(
        KITCHENS.map((kitchen) => [
          kitchen.id,
          annotatedOrders
            .filter(
              (order) =>
                order.status === 'accepted' && order.kitchen === kitchen.id,
            )
            .sort((a, b) => a.placedAt - b.placedAt),
        ]),
      ),
    [annotatedOrders],
  );

  const autoTarget = autoAssignKitchen(orders);

  function navigate(nextView) {
    setView(nextView);
    if (window.location.hash !== `#${nextView}`) {
      window.history.replaceState(null, '', `#${nextView}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleModeChange(nextMode) {
    if (nextMode === 'live') {
      setLiveMinutes(getISTMinutes());
    }
    setMode(nextMode);
  }

  function handlePickTime(minutes) {
    if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 24 * 60) return;
    setSimMinutes(minutes);
    setMode('simulated');
  }

  function updateField(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => {
      if (!previous[field] && !(previous.form && (field === 'veg' || field === 'nonVeg'))) {
        return previous;
      }
      const next = { ...previous };
      delete next[field];
      if (field === 'veg' || field === 'nonVeg') delete next.form;
      return next;
    });
  }

  function handleSubmit(event) {
    event.preventDefault();

    const validation = validateOrderInput(form);
    if (!validation.isValid) {
      setErrors(validation.errors);
      setFeedback(null);
      return;
    }

    try {
      const order = createOrder({
        officeName: form.officeName,
        veg: form.veg,
        nonVeg: form.nonVeg,
        kitchenChoice: form.kitchenChoice,
        placedAt: effectiveMinutes,
        orders,
      });

      const nextTotals = computeTotals([...orders, order]);

      setOrders((previous) => [...previous, order]);
      setErrors({});
      setFeedback({ order, nextTotal: nextTotals.grand.total });
      setForm((previous) => ({
        ...EMPTY_FORM,
        kitchenChoice: previous.kitchenChoice,
      }));
      window.requestAnimationFrame(() => officeInputRef.current?.focus());
    } catch (error) {
      setErrors({ form: error.message || 'The order could not be placed.' });
      setFeedback(null);
    }
  }

  function handleReset() {
    setOrders(getSampleOrders());
    setForm(EMPTY_FORM);
    setErrors({});
    setFeedback(null);
  }

  const acceptedTotal = totals.grand.total;
  const rejectedCount = rejectedOrders.length;
  const draftTotal = getDraftBoxes(form.veg) + getDraftBoxes(form.nonVeg);
  const remainingAfterDraft = totals.remaining - draftTotal;

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>

      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              AT
            </span>
            <span className="brand-text">
              <span className="brand-name">Annapoorna Tiffin Centre</span>
              <span className="brand-sub">Office lunch operations · Mysuru</span>
            </span>
          </div>

          <div className="topbar-controls">
            <TimePanel
              mode={mode}
              simMinutes={simMinutes}
              effectiveMinutes={effectiveMinutes}
              onModeChange={handleModeChange}
              onPickTime={handlePickTime}
            />
          </div>
        </div>
      </header>

      <nav className="site-nav no-print" aria-label="Main views">
        <div className="nav-inner">
          <div className="nav-tabs">
            <button
              type="button"
              className={`nav-tab ${view === 'order' ? 'is-active' : ''}`}
              aria-current={view === 'order' ? 'page' : undefined}
              onClick={() => navigate('order')}
            >
              Office order
            </button>
            <button
              type="button"
              className={`nav-tab ${view === 'kitchen' ? 'is-active' : ''}`}
              aria-current={view === 'kitchen' ? 'page' : undefined}
              onClick={() => navigate('kitchen')}
            >
              Kitchen tally
              <span className="nav-count">{acceptedTotal}</span>
            </button>
          </div>

          <div className="nav-meta">
            <span>
              Cutoff <strong>10:00 AM IST</strong>
            </span>
            <span>
              Capacity <strong>{DAILY_CAPACITY} boxes/day</strong>
            </span>
          </div>
        </div>
      </nav>

      <main className="main" id="main">
        {view === 'order' ? (
          <>
            <header className="page-header">
              <div>
                <h1 className="page-title">Office lunch order</h1>
                <p className="page-sub">
                  Place today&apos;s order before 10:00 AM IST. Accepted orders appear on
                  the kitchen tally immediately.
                </p>
              </div>
              <div className="page-actions">
                <span className="date-chip">{dateLabel} · IST</span>
              </div>
            </header>

            <div className="order-layout">
              <section className="card order-card" aria-labelledby="order-form-title">
                <div className="card-head">
                  <div>
                    <h2 id="order-form-title">Order details</h2>
                    <p className="card-sub">All fields are for today&apos;s lunch service.</p>
                  </div>
                  <span
                    className={`badge ${cutoffOpen ? 'badge--open' : 'badge--nonveg'}`}
                  >
                    {cutoffOpen ? 'Accepting orders' : 'Cutoff passed'}
                  </span>
                </div>

                <div className="card-body">
                  {feedback && (
                    <div
                      className={`notice ${
                        feedback.order.status === 'accepted'
                          ? 'notice--success'
                          : 'notice--error'
                      }`}
                      role={feedback.order.status === 'accepted' ? 'status' : 'alert'}
                      aria-live="polite"
                    >
                      <div>
                        <p className="notice-title">
                          {feedback.order.status === 'accepted'
                            ? 'Order accepted'
                            : 'Order rejected — after the 10:00 AM cutoff'}
                        </p>
                        <p className="notice-body">
                          <strong>{feedback.order.officeName}</strong> ·{' '}
                          {feedback.order.veg} veg, {feedback.order.nonVeg} non-veg ·
                          placed {formatTime12(feedback.order.placedAt)} IST.{' '}
                          {feedback.order.status === 'accepted' ? (
                            <>
                              Assigned to{' '}
                              <strong>{getKitchenLabel(feedback.order.kitchen)}</strong>.
                              Today&apos;s accepted total is now{' '}
                              <strong>
                                {feedback.nextTotal} of {DAILY_CAPACITY} boxes
                              </strong>
                              {feedback.nextTotal > DAILY_CAPACITY
                                ? ` — ${feedback.nextTotal - DAILY_CAPACITY} boxes over capacity.`
                                : '.'}
                            </>
                          ) : (
                            <>
                              It is recorded in the late-order log below with a
                              timestamp and is <strong>not counted</strong> in any
                              kitchen total.
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                  )}

                  {errors.form && (
                    <div className="notice notice--error" role="alert">
                      <div>
                        <p className="notice-title">Check the order</p>
                        <p className="notice-body">{errors.form}</p>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} noValidate>
                    <div className="field-grid">
                      <div className="field field--full">
                        <label htmlFor="office-name">Office name</label>
                        <input
                          ref={officeInputRef}
                          id="office-name"
                          name="officeName"
                          type="text"
                          autoComplete="organization"
                          maxLength={80}
                          placeholder="e.g. Hebbal software office"
                          value={form.officeName}
                          onChange={(event) =>
                            updateField('officeName', event.target.value)
                          }
                          aria-invalid={Boolean(errors.officeName)}
                          aria-describedby={
                            errors.officeName ? 'office-name-error' : 'office-name-hint'
                          }
                          className={errors.officeName ? 'has-error' : ''}
                        />
                        {errors.officeName ? (
                          <p className="field-error" id="office-name-error">
                            {errors.officeName}
                          </p>
                        ) : (
                          <p className="hint" id="office-name-hint">
                            Use the name your kitchen staff will recognise.
                          </p>
                        )}
                      </div>

                      <fieldset className="field field--full kitchen-fieldset">
                        <legend className="field-label">Prep kitchen</legend>
                        <div className="kitchen-options">
                          <label
                            className={`kitchen-option kitchen-option--auto ${
                              form.kitchenChoice === 'auto' ? 'is-selected' : ''
                            }`}
                          >
                            <input
                              type="radio"
                              name="kitchenChoice"
                              value="auto"
                              checked={form.kitchenChoice === 'auto'}
                              onChange={() => updateField('kitchenChoice', 'auto')}
                            />
                            <span className="option-copy">
                              <span className="option-title">Auto-balance</span>
                              <span className="option-meta">
                                Send to the kitchen with fewer boxes today —{' '}
                                {getKitchenLabel(autoTarget)} ({totals[autoTarget].total}{' '}
                                boxes).
                              </span>
                            </span>
                          </label>

                          {KITCHENS.map((kitchen) => (
                            <label
                              key={kitchen.id}
                              className={`kitchen-option ${
                                form.kitchenChoice === kitchen.id ? 'is-selected' : ''
                              }`}
                            >
                              <input
                                type="radio"
                                name="kitchenChoice"
                                value={kitchen.id}
                                checked={form.kitchenChoice === kitchen.id}
                                onChange={() => updateField('kitchenChoice', kitchen.id)}
                              />
                              <span className="option-copy">
                                <span className="option-title">{kitchen.label}</span>
                                <span className="option-meta">
                                  {totals[kitchen.id].total} boxes today
                                </span>
                              </span>
                            </label>
                          ))}
                        </div>
                        <p className="hint">
                          A second order from the same office is kept as an additional
                          order, not merged or overwritten.
                        </p>
                      </fieldset>

                      <div className="field">
                        <label htmlFor="veg-boxes">Veg boxes</label>
                        <input
                          id="veg-boxes"
                          name="veg"
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={form.veg}
                          onChange={(event) => updateField('veg', event.target.value)}
                          aria-invalid={Boolean(errors.veg)}
                          aria-describedby={errors.veg ? 'veg-error' : 'veg-hint'}
                          className={errors.veg ? 'has-error' : ''}
                        />
                        {errors.veg ? (
                          <p className="field-error" id="veg-error">
                            {errors.veg}
                          </p>
                        ) : (
                          <p className="hint" id="veg-hint">
                            Whole boxes only. Leave blank for none.
                          </p>
                        )}
                      </div>

                      <div className="field">
                        <label htmlFor="nonveg-boxes">Non-veg boxes</label>
                        <input
                          id="nonveg-boxes"
                          name="nonVeg"
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={form.nonVeg}
                          onChange={(event) =>
                            updateField('nonVeg', event.target.value)
                          }
                          aria-invalid={Boolean(errors.nonVeg)}
                          aria-describedby={
                            errors.nonVeg ? 'nonveg-error' : 'nonveg-hint'
                          }
                          className={errors.nonVeg ? 'has-error' : ''}
                        />
                        {errors.nonVeg ? (
                          <p className="field-error" id="nonveg-error">
                            {errors.nonVeg}
                          </p>
                        ) : (
                          <p className="hint" id="nonveg-hint">
                            Whole boxes only. Leave blank for none.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="form-actions">
                      <p className="form-note">
                        Order time <strong>{formatTime12(effectiveMinutes)} IST</strong>.
                        {cutoffOpen
                          ? ' Orders at 10:00 are accepted; 10:01 is late.'
                          : ' The cutoff has passed, so this order will be logged as rejected.'}
                      </p>
                      <div className="form-action-group">
                        {draftTotal > 0 && (
                          <span
                            className={`draft-pill no-print ${
                              remainingAfterDraft >= 0 ? 'draft-pill--ok' : 'draft-pill--over'
                            }`}
                          >
                            Total: {draftTotal} boxes · {Math.abs(remainingAfterDraft)}{' '}
                            {remainingAfterDraft >= 0 ? 'remaining' : 'over capacity'}
                          </span>
                        )}
                        <button className="btn btn--primary" type="submit">
                          Place order
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              </section>

              <aside className="order-side" aria-label="Today's position">
                <section className="card position-card">
                  <div className="card-head">
                    <div>
                      <h2>Today&apos;s position</h2>
                      <p className="card-sub">Accepted orders only</p>
                    </div>
                    <span className="badge badge--neutral">
                      {orderCountLabel(totals.grand.orders)}
                    </span>
                  </div>
                  <div className="card-body">
                    <div className="kv-list">
                      <div className="capacity-hero">
                        <div className="kv">
                          <span>Accepted boxes</span>
                          <strong>
                            {acceptedTotal}
                            <span className="kv-unit"> / {DAILY_CAPACITY}</span>
                          </strong>
                        </div>
                        <div className="capacity-block">
                          <div className="capacity-track">
                            <div
                              className={`capacity-fill ${
                                totals.isOverCapacity ? 'capacity-fill--over' : ''
                              }`}
                              style={{
                                width: `${getCapacityPercent(acceptedTotal)}%`,
                                backgroundColor: getCapacityFillColor(totals.utilization),
                              }}
                            />
                          </div>
                          <p className={`capacity-caption ${totals.utilization >= 0.9 ? 'capacity-caption--alert' : ''}`}>
                            {totals.remaining >= 0 ? (
                              <>
                                <span className="num-inline">{totals.remaining}</span> of{" "}
                                <span className="num-inline">{DAILY_CAPACITY}</span> boxes remaining
                              </>
                            ) : (
                              <>
                                <span className="num-inline">{Math.abs(totals.remaining)}</span> boxes over capacity
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="kv">
                        <span>Veg boxes</span>
                        <strong>{totals.grand.veg}</strong>
                      </div>
                      <div className="kv">
                        <span>Non-veg boxes</span>
                        <strong>{totals.grand.nonVeg}</strong>
                      </div>
                      <div className="kv">
                        <span>Kitchen 1 · Hebbal</span>
                        <strong>{totals.kitchen1.total}</strong>
                      </div>
                      <div className="kv">
                        <span>Kitchen 2 · Saraswathipuram</span>
                        <strong>{totals.kitchen2.total}</strong>
                      </div>
                    </div>

                    <div className="cutoff-box">
                      <span
                        className={`badge ${
                          cutoffOpen ? 'badge--open' : 'badge--nonveg'
                        }`}
                      >
                        {cutoffOpen ? 'Accepting orders' : 'Cutoff passed'}
                      </span>
                      <p>
                        Current clock{' '}
                        <strong>{formatTime12(effectiveMinutes)} IST</strong>. The
                        10:00 AM cutoff is enforced in code: 10:00 is accepted, 10:01
                        is rejected.
                      </p>
                      {mode === 'live' && !cutoffOpen && (
                        <p className="demo-note">
                          Demo tip: choose <strong>Simulated</strong> above, then
                          9:45 AM, to test an accepted order.
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn--secondary btn--block reset-button"
                      onClick={handleReset}
                    >
                      Reset to sample data
                    </button>
                    <p className="reset-note">
                      Restores the four sample orders from the brief.
                    </p>
                  </div>
                </section>
              </aside>
            </div>

            <section className="card ledger-card" aria-labelledby="accepted-title">
              <div className="card-head">
                <div>
                  <h2 id="accepted-title">Accepted orders</h2>
                  <p className="card-sub">
                    Every accepted order for today, newest first. Counted in the
                    kitchen totals.
                  </p>
                </div>
                <div className="ledger-badges">
                  <span className="badge badge--veg">
                    {totals.grand.orders} accepted
                  </span>
                  <span className="badge badge--neutral card-count">
                    {acceptedTotal} boxes
                  </span>
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="sr-only">
                    Accepted lunch orders for today
                  </caption>
                  <thead>
                    <tr>
                      <th>Placed (IST)</th>
                      <th>Office</th>
                      <th>Kitchen</th>
                      <th className="num">Veg</th>
                      <th className="num">Non-veg</th>
                      <th className="num">Total</th>
                    </tr>
                  </thead>
                  {acceptedOrders.length === 0 ? (
                    <tbody>
                      <tr>
                        <td colSpan={6} className="empty">
                          No accepted orders yet. Place the first order above.
                        </td>
                      </tr>
                    </tbody>
                  ) : (
                    <>
                      <tbody>
                        {acceptedOrders.map((order) => (
                          <tr key={order.id}>
                            <td className="time-cell">
                              {formatTime24(order.placedAt)}
                            </td>
                            <td>
                              <span className="office-name">{order.officeName}</span>
                              {order.isAdditional && (
                                <span className="badge badge--neutral additional-badge">
                                  Additional #{order.officeSequence}
                                </span>
                              )}
                            </td>
                            <td>{getKitchenLabel(order.kitchen)}</td>
                            <td className="num">
                              <span className={`meal-badge ${order.veg > 0 ? 'meal-badge--veg' : 'meal-badge--zero'}`}>{order.veg}</span>
                            </td>
                            <td className="num">
                              <span className={`meal-badge ${order.nonVeg > 0 ? 'meal-badge--nonveg' : 'meal-badge--zero'}`}>{order.nonVeg}</span>
                            </td>
                            <td className="num total-cell">
                              {order.veg + order.nonVeg}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={3}>Accepted total</td>
                          <td className="num">{totals.grand.veg}</td>
                          <td className="num">{totals.grand.nonVeg}</td>
                          <td className="num">{acceptedTotal}</td>
                        </tr>
                      </tfoot>
                    </>
                  )}
                </table>
              </div>
            </section>

            <section
              className="card rejected-card section-gap"
              aria-labelledby="rejected-title"
            >
              <div className="card-head">
                <div>
                  <h2 id="rejected-title">Rejected / late orders</h2>
                  <p className="card-sub">
                    Kept with a timestamp so offices cannot dispute the cutoff.
                    Never included in kitchen totals.
                  </p>
                </div>
                <span className="badge badge--nonveg">
                  {rejectedCount} rejected
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="sr-only">
                    Late orders rejected after the 10:00 AM cutoff
                  </caption>
                  <thead>
                    <tr>
                      <th>Placed (IST)</th>
                      <th>Office</th>
                      <th>Requested</th>
                      <th>Reason</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rejectedOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="empty">
                          No late orders today.
                        </td>
                      </tr>
                    ) : (
                      rejectedOrders.map((order) => (
                        <tr key={order.id}>
                          <td className="time-cell">
                            {formatTime24(order.placedAt)}
                          </td>
                          <td>
                            <span className="office-name">{order.officeName}</span>
                          </td>
                          <td>
                            {order.veg} veg · {order.nonVeg} non-veg
                          </td>
                          <td>{order.reason}</td>
                          <td>
                            <span className="badge badge--nonveg">Rejected</span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          <>
            <header className="page-header">
              <div>
                <h1 className="page-title">Kitchen tally</h1>
                <p className="page-sub">
                  Live veg and non-veg counts for both kitchens. Accepted orders
                  only — late orders are excluded.
                </p>
              </div>
              <div className="page-actions">
                <span className="date-chip">{dateLabel} · IST</span>
                <button
                  type="button"
                  className="btn btn--primary btn--sm no-print"
                  onClick={() => window.print()}
                >
                  Print tally
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm no-print"
                  onClick={handleReset}
                >
                  Reset sample data
                </button>
              </div>
            </header>

            <div className="print-only print-header">
              <div>
                <p className="print-kicker">
                  Annapoorna Tiffin Centre · Mysuru
                </p>
                <h2>Kitchen tally sheet</h2>
                <p>
                  {dateLabel} · Orders closed at 10:00 AM IST · Accepted orders
                  only
                </p>
              </div>
              <div className="print-total">
                <span>Grand total</span>
                <strong>{acceptedTotal} boxes</strong>
              </div>
            </div>

            <div
              className={`status-strip no-print ${
                cutoffOpen ? '' : 'status-strip--closed'
              }`}
            >
              <span
                className={`badge ${cutoffOpen ? 'badge--open' : 'badge--nonveg'}`}
              >
                {cutoffOpen ? 'Accepting orders' : 'Cutoff passed'}
              </span>
              <p>
                {cutoffOpen ? (
                  <>
                    Orders close at <strong>10:00 AM IST</strong>. It is{' '}
                    <strong>{formatTime12(effectiveMinutes)}</strong> now; accepted
                    orders update this tally immediately.
                  </>
                ) : (
                  <>
                    It is <strong>{formatTime12(effectiveMinutes)} IST</strong>. The
                    cutoff has passed; late orders stay in the office ledger but are
                    excluded from this tally.
                  </>
                )}
              </p>
            </div>

            <div className="stat-grid">
              <section className="stat-card stat-card--kitchen" aria-label="Kitchen 1 totals">
                <span className="stat-label">Kitchen 1 · Hebbal</span>
                <span className="stat-value">
                  {totals.kitchen1.total}
                  <span className="stat-unit">boxes</span>
                </span>
                <span className="stat-meta">
                  {totals.kitchen1.veg} veg · {totals.kitchen1.nonVeg} non-veg ·{' '}
                  {orderCountLabel(totals.kitchen1.orders)}
                </span>
              </section>

              <section className="stat-card stat-card--kitchen stat-card--kitchen2" aria-label="Kitchen 2 totals">
                <span className="stat-label">Kitchen 2 · Saraswathipuram</span>
                <span className="stat-value">
                  {totals.kitchen2.total}
                  <span className="stat-unit">boxes</span>
                </span>
                <span className="stat-meta">
                  {totals.kitchen2.veg} veg · {totals.kitchen2.nonVeg} non-veg ·{' '}
                  {orderCountLabel(totals.kitchen2.orders)}
                </span>
              </section>

              <section
                className="stat-card stat-card--grand"
                aria-label="Grand total against daily capacity"
              >
                <div className="stat-topline">
                  <span className="stat-label">Grand total</span>
                  {totals.isOverCapacity ? (
                    <span className="badge badge--nonveg">Over capacity</span>
                  ) : totals.isAtCapacity ? (
                    <span className="badge badge--warn">At capacity</span>
                  ) : (
                    <span className="badge badge--on-dark">Within capacity</span>
                  )}
                </div>
                <span className="stat-value">
                  {acceptedTotal}
                  <span className="stat-unit">of {DAILY_CAPACITY} boxes</span>
                </span>
                <span className="stat-meta">
                  {totals.grand.veg} veg · {totals.grand.nonVeg} non-veg ·{' '}
                  {totals.grand.orders} accepted{' '}
                  {totals.grand.orders === 1 ? 'order' : 'orders'}
                </span>
                <div className="capacity-wrap">
                  <div className="capacity-track">
                    <div
                      className={`capacity-fill ${
                        totals.isOverCapacity ? 'capacity-fill--over' : ''
                      }`}
                      style={{
                        width: `${getCapacityPercent(acceptedTotal)}%`,
                        backgroundColor: getCapacityFillColor(totals.utilization),
                      }}
                    />
                  </div>
                  <p className={`capacity-caption ${totals.utilization >= 0.9 ? 'capacity-caption--alert' : ''}`}>
                    {totals.remaining >= 0 ? (
                      <>
                        <span className="num-inline">{totals.remaining}</span> boxes remaining ·{" "}
                        <span className="num-inline">{Math.floor(totals.utilization * 100)}%</span> used
                      </>
                    ) : (
                      <>
                        <span className="num-inline">{Math.abs(totals.remaining)}</span> boxes over the daily capacity
                      </>
                    )}
                  </p>
                </div>
              </section>
            </div>

            {totals.isOverCapacity && (
              <div className="notice notice--error capacity-warning" role="alert">
                <div>
                  <p className="notice-title">Capacity warning</p>
                  <p className="notice-body">
                    Accepted orders total <strong>{acceptedTotal} boxes</strong>,{' '}
                    {acceptedTotal - DAILY_CAPACITY} over the {DAILY_CAPACITY}-box
                    daily capacity. Call both kitchens before production starts.
                  </p>
                </div>
              </div>
            )}

            <section className="card tally-card" aria-labelledby="summary-title">
              <div className="card-head">
                <div>
                  <h2 id="summary-title">Kitchen tally summary</h2>
                  <p className="card-sub">
                    Today · cutoff 10:00 AM IST · accepted orders only
                  </p>
                </div>
                <span
                  className={`badge ${
                    totals.isOverCapacity ? 'badge--nonveg' : 'badge--ready'
                  }`}
                >
                  {totals.isOverCapacity ? 'Check capacity' : 'Ready to prep'}
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table tally-table">
                  <caption className="sr-only">
                    Today's accepted boxes by kitchen
                  </caption>
                  <thead>
                    <tr>
                      <th>Kitchen</th>
                      <th className="num">Orders</th>
                      <th className="num">Veg</th>
                      <th className="num">Non-veg</th>
                      <th className="num">Total boxes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {KITCHENS.map((kitchen) => (
                      <tr key={kitchen.id}>
                        <td className="office-name">{kitchen.label}</td>
                        <td className="num">{totals[kitchen.id].orders}</td>
                        <td className="num">{totals[kitchen.id].veg}</td>
                        <td className="num">{totals[kitchen.id].nonVeg}</td>
                        <td className="num total-cell">
                          {totals[kitchen.id].total}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Grand total</td>
                      <td className="num">{totals.grand.orders}</td>
                      <td className="num">{totals.grand.veg}</td>
                      <td className="num">{totals.grand.nonVeg}</td>
                      <td className="num">{acceptedTotal}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="card-foot">
                Daily capacity {DAILY_CAPACITY} boxes.{' '}
                {totals.remaining >= 0
                  ? `${totals.remaining} boxes remaining.`
                  : `${Math.abs(totals.remaining)} boxes over capacity — call both kitchens.`}{' '}
                {rejectedCount > 0
                  ? `${rejectedCount} late order${
                      rejectedCount === 1 ? '' : 's'
                    } excluded from these totals.`
                  : 'No late orders today.'}
              </div>
            </section>

            <div className="kitchen-grid">
              {KITCHENS.map((kitchen) => {
                const kitchenOrders = acceptedByKitchen[kitchen.id];
                const kitchenTotals = totals[kitchen.id];

                return (
                  <section
                    key={kitchen.id}
                    className={`card kitchen-card kitchen-card--kitchen ${
                      kitchen.id === 'kitchen2' ? 'kitchen-card--kitchen2' : ''
                    }`}
                    aria-labelledby={`${kitchen.id}-title`}
                  >
                    <div className="card-head">
                      <div>
                        <h2 id={`${kitchen.id}-title`}>{kitchen.label}</h2>
                        <p className="card-sub">
                          {kitchenOrders.length} accepted{' '}
                          {kitchenOrders.length === 1 ? 'order' : 'orders'} ·{' '}
                          {kitchenTotals.veg} veg / {kitchenTotals.nonVeg} non-veg
                        </p>
                      </div>
                      <span className="badge badge--neutral card-count">
                        {kitchenTotals.total} boxes
                      </span>
                    </div>
                    <div className="table-wrap">
                      {kitchenOrders.length === 0 ? (
                        <p className="empty">No accepted orders for this kitchen yet.</p>
                      ) : (
                        <table className="data-table">
                          <caption className="sr-only">
                            Accepted orders for {kitchen.label}
                          </caption>
                          <thead>
                            <tr>
                              <th>Time</th>
                              <th>Office</th>
                              <th className="num">Veg</th>
                              <th className="num">Non-veg</th>
                              <th className="num">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {kitchenOrders.map((order) => (
                              <tr key={order.id}>
                                <td className="time-cell">
                                  {formatTime24(order.placedAt)}
                                </td>
                                <td>
                                  <span className="office-name">
                                    {order.officeName}
                                  </span>
                                  {order.isAdditional && (
                                    <span className="badge badge--neutral additional-badge">
                                      Additional #{order.officeSequence}
                                    </span>
                                  )}
                                </td>
                                <td className="num">
                                  <span className={`meal-badge ${order.veg > 0 ? 'meal-badge--veg' : 'meal-badge--zero'}`}>{order.veg}</span>
                                </td>
                                <td className="num">
                                  <span className={`meal-badge ${order.nonVeg > 0 ? 'meal-badge--nonveg' : 'meal-badge--zero'}`}>{order.nonVeg}</span>
                                </td>
                                <td className="num total-cell">
                                  {order.veg + order.nonVeg}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr>
                              <td colSpan={2}>Kitchen total</td>
                              <td className="num">{kitchenTotals.veg}</td>
                              <td className="num">{kitchenTotals.nonVeg}</td>
                              <td className="num">{kitchenTotals.total}</td>
                            </tr>
                          </tfoot>
                        </table>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>

            <p className="tally-note">
              Late orders are recorded separately and are never included in any
              kitchen count. Totals are calculated from the accepted-order ledger,
              not typed in by hand.
            </p>
          </>
        )}
      </main>

      <footer className="site-footer no-print">
        <div className="footer-inner">
          <span>Annapoorna Tiffin Centre · Mysuru · Demo with sample data</span>
          <span>All times IST · Data saved in this browser</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
