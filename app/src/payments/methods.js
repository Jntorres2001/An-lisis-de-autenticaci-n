const { PaymentMethod } = require('../contracts');

/**
 * O - OPEN/CLOSED
 *
 *   PaymentMethod
 *        ├── CardPayment          (credit_card / debit_card -> external provider)
 *        ├── ExternalWalletPayment (paypal                  -> external provider)
 *        └── CashOnDeliveryPayment (cash_on_delivery        -> no provider, stays 'pending')
 *
 * To add a new method (e.g. 'esewa') a new class is created and registered in
 * PaymentMethodRegistry. PurchaseService is NOT modified.
 */
class CardPayment extends PaymentMethod {
  constructor(gateway, code = 'credit_card') { super(); this.gateway = gateway; this._code = code; }
  get code() { return this._code; }
  async process(amount, reference) {
    const r = await this.gateway.pay(amount, reference);
    return { status: 'completed', transactionId: r.transactionId };
  }
}

class ExternalWalletPayment extends PaymentMethod {
  constructor(gateway) { super(); this.gateway = gateway; }
  get code() { return 'paypal'; }
  async process(amount, reference) {
    const r = await this.gateway.pay(amount, `WALLET-${reference}`);
    return { status: 'completed', transactionId: r.transactionId };
  }
}

class CashOnDeliveryPayment extends PaymentMethod {
  get code() { return 'cash_on_delivery'; }
  async process() {
    return { status: 'pending', transactionId: null }; // collected on delivery
  }
}

class PaymentMethodRegistry {
  constructor() { this.methods = new Map(); }
  register(method) { this.methods.set(method.code, method); return this; }
  get(code) { return this.methods.get(code) || null; }
  codes() { return [...this.methods.keys()]; }
}

module.exports = { CardPayment, ExternalWalletPayment, CashOnDeliveryPayment, PaymentMethodRegistry };
