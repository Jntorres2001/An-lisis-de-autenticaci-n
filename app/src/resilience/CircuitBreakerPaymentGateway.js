const { IPaymentGateway } = require('../contracts');

/**
 * Decorator that wraps any IPaymentGateway (here, the Adapter) with the Circuit Breaker.
 * It fulfills the same IPaymentGateway contract, so the rest of the system sees no difference.
 */
class CircuitBreakerPaymentGateway extends IPaymentGateway {
  constructor(innerGateway, circuitBreaker) {
    super();
    this.inner = innerGateway;
    this.breaker = circuitBreaker;
  }

  async pay(amount, reference) {
    return this.breaker.execute(() => this.inner.pay(amount, reference));
  }
}

module.exports = CircuitBreakerPaymentGateway;
