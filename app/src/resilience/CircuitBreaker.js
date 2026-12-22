const { CircuitOpenError } = require('../errors/AppError');

const STATES = Object.freeze({ CLOSED: 'CLOSED', OPEN: 'OPEN', HALF_OPEN: 'HALF-OPEN' });

/**
 * CIRCUIT BREAKER PATTERN
 *  CLOSED    : calls go through. Consecutive failures are counted.
 *  OPEN      : after `failureThreshold` failures the service is NOT called (fail fast)
 *              during `openTimeoutMs`.
 *  HALF-OPEN : when the time is over, ONE trial call is allowed.
 *              success -> CLOSED ; failure -> OPEN again.
 */
class CircuitBreaker {
  constructor({ name = 'circuit', failureThreshold = 3, openTimeoutMs = 15000, logger = console } = {}) {
    this.name = name;
    this.failureThreshold = failureThreshold;
    this.openTimeoutMs = openTimeoutMs;
    this.logger = logger;
    this.state = STATES.CLOSED;
    this.failures = 0;
    this.openedAt = null;
    this.halfOpenTrialInFlight = false;
    this.stats = { calls: 0, successes: 0, failures: 0, rejected: 0 };
    this.history = [{ at: new Date().toISOString(), from: null, to: STATES.CLOSED, reason: 'start' }];
  }

  transition(to, reason) {
    if (this.state === to) return;
    const from = this.state;
    this.state = to;
    this.history.push({ at: new Date().toISOString(), from, to, reason });
    if (this.history.length > 50) this.history.shift();
    this.logger.log(`[CIRCUIT ${this.name}] ${from} -> ${to}  (${reason})`);
  }

  remainingOpenMs() {
    if (this.state !== STATES.OPEN) return 0;
    return Math.max(0, this.openTimeoutMs - (Date.now() - this.openedAt));
  }

  async execute(fn) {
    this.stats.calls++;
    if (this.state === STATES.OPEN) {
      if (this.remainingOpenMs() > 0) {
        this.stats.rejected++;
        this.logger.log(`[CIRCUIT ${this.name}] OPEN -> call REJECTED without contacting the service (retry in ${Math.ceil(this.remainingOpenMs() / 1000)} s)`);
        throw new CircuitOpenError(`Circuit Breaker OPEN: payment service temporarily suspended. Retry in ${Math.ceil(this.remainingOpenMs() / 1000)} s.`, { state: this.state });
      }
      this.transition(STATES.HALF_OPEN, `${this.openTimeoutMs / 1000} s elapsed, one trial call is allowed`);
    }
    if (this.state === STATES.HALF_OPEN) {
      if (this.halfOpenTrialInFlight) {
        this.stats.rejected++;
        throw new CircuitOpenError('Circuit Breaker HALF-OPEN: a trial call is already in progress.', { state: this.state });
      }
      this.halfOpenTrialInFlight = true;
      this.logger.log(`[CIRCUIT ${this.name}] HALF-OPEN -> running the trial call`);
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure(err);
      throw err;
    } finally {
      this.halfOpenTrialInFlight = false;
    }
  }

  onSuccess() {
    this.stats.successes++;
    if (this.state === STATES.HALF_OPEN) this.transition(STATES.CLOSED, 'the trial call succeeded');
    this.failures = 0;
  }

  onFailure(err) {
    this.stats.failures++;
    if (this.state === STATES.HALF_OPEN) {
      this.openedAt = Date.now();
      this.transition(STATES.OPEN, `the trial call failed: ${err.message}`);
      return;
    }
    this.failures++;
    this.logger.log(`[CIRCUIT ${this.name}] failure ${this.failures}/${this.failureThreshold} in CLOSED: ${err.message}`);
    if (this.failures >= this.failureThreshold) {
      this.openedAt = Date.now();
      this.transition(STATES.OPEN, `${this.failures} consecutive failures`);
    }
  }

  snapshot() {
    return {
      name: this.name,
      state: this.state,
      consecutiveFailures: this.failures,
      failureThreshold: this.failureThreshold,
      openTimeoutMs: this.openTimeoutMs,
      remainingOpenMs: this.remainingOpenMs(),
      stats: this.stats,
      history: this.history.slice(-15),
    };
  }

  reset() {
    this.failures = 0;
    this.transition(STATES.CLOSED, 'manual reset');
  }
}

CircuitBreaker.STATES = STATES;
module.exports = CircuitBreaker;
