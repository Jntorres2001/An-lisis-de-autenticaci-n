const { IPaymentGateway } = require('../contracts');
const { PaymentError } = require('../errors/AppError');

/**
 * ADAPTER PATTERN
 *
 *  Application ->  expects: gateway.pay(amount, reference)  => { approved, transactionId }
 *  Provider    ->  offers:  POST /legacy/executeTransaction { value, code }
 *                           value = amount in CENTS (integer), code = "EC-<reference>"
 *                           response { transactionCode, statusCode: '00' | 'xx', statusText }
 *
 *  The Adapter translates the call and the response, so PurchaseService
 *  knows nothing about the format of the external provider.
 */
class ExternalPaymentAdapter extends IPaymentGateway {
  constructor({ baseUrl, timeoutMs = 3000, logger = console }) {
    super();
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
    this.logger = logger;
  }

  async pay(amount, reference) {
    // 1) Request transformation
    const value = Math.round(Number(amount) * 100);           // dollars -> cents
    const code = `EC-${reference}`;                            // provider reference format
    this.logger.log(`[ADAPTER] pay(${amount}, '${reference}') -> executeTransaction(value=${value}, code='${code}')`);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    let res;
    try {
      res = await fetch(`${this.baseUrl}/legacy/executeTransaction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value, code }),
        signal: ctrl.signal,
      });
    } catch (e) {
      throw new PaymentError(`External service unavailable (${e.name === 'AbortError' ? 'timeout' : e.message})`);
    } finally {
      clearTimeout(timer);
    }

    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.statusCode !== '00') {
      throw new PaymentError(`Provider rejected/failed: HTTP ${res.status} ${body.statusText || ''}`.trim());
    }

    // 2) Response transformation to the application format
    const result = { approved: true, transactionId: body.transactionCode, provider: 'LegacyPayProvider' };
    this.logger.log(`[ADAPTER] response {statusCode:'00', transactionCode:'${body.transactionCode}'} -> {approved:true, transactionId:'${result.transactionId}'}`);
    return result;
  }
}

module.exports = ExternalPaymentAdapter;
