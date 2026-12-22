const fs = require('fs');
const path = require('path');
const { IObserver } = require('../../contracts');

/** Observer 1: stores the event in the audit_log table. */
class AuditObserver extends IObserver {
  constructor(auditRepository) { super(); this.audit = auditRepository; }
  async update(eventName, p) {
    await this.audit.write({
      operator: p.operator || 'system', action: eventName, entity: 'orders',
      entityId: p.orderId || null, result: 'EVENT', detail: p,
    });
  }
}

/** Observer 2: sends a notification to the customer through an INotificationChannel (Liskov). */
class NotificationObserver extends IObserver {
  constructor(channel) { super(); this.channel = channel; }
  async update(eventName, p) {
    if (eventName === 'ORDER_CONFIRMED') {
      await this.channel.send('Order confirmed',
        `Hello ${p.customerName}, your order #${p.orderId} for $${p.total} was confirmed (payment: ${p.paymentStatus}).`);
    } else {
      await this.channel.send('Order NOT processed', `The purchase of ${p.customerName || 'customer'} failed: ${p.reason}`);
    }
  }
}

/** Observer 3: activity record in the file logs/activity.log */
class ActivityLogObserver extends IObserver {
  constructor(dir) { super(); fs.mkdirSync(dir, { recursive: true }); this.file = path.join(dir, 'activity.log'); }
  async update(eventName, p) {
    await fs.promises.appendFile(this.file, `${new Date().toISOString()} ${eventName} ${JSON.stringify(p)}\n`);
  }
}

/** Observer 4: feeds the "Events" panel of the web interface (in memory). */
class UiFeedObserver extends IObserver {
  constructor(max = 40) { super(); this.max = max; this.items = []; }
  async update(eventName, p) {
    this.items.unshift({ at: new Date().toISOString(), event: eventName, ...p });
    this.items = this.items.slice(0, this.max);
  }
  list() { return this.items; }
}

module.exports = { AuditObserver, NotificationObserver, ActivityLogObserver, UiFeedObserver };
