const { IEventPublisher } = require('../contracts');

/**
 * OBSERVER PATTERN - Subject (publisher).
 * Services publish events (ORDER_CONFIRMED, ORDER_FAILED) without knowing who reacts.
 * A failing observer does not affect the others or the already confirmed operation.
 */
class EventBus extends IEventPublisher {
  constructor(logger = console) { super(); this.logger = logger; this.subscribers = new Map(); }

  subscribe(eventName, observer) {
    if (!this.subscribers.has(eventName)) this.subscribers.set(eventName, []);
    this.subscribers.get(eventName).push(observer);
    return this;
  }

  async publish(eventName, payload) {
    const observers = this.subscribers.get(eventName) || [];
    this.logger.log(`[OBSERVER] event ${eventName} -> notifying ${observers.length} observers: ${observers.map((o) => o.name).join(', ')}`);
    const results = await Promise.allSettled(observers.map((o) => o.update(eventName, payload)));
    results.forEach((r, i) => {
      if (r.status === 'rejected') this.logger.log(`[OBSERVER] ${observers[i].name} failed: ${r.reason.message}`);
    });
    return observers.map((o, i) => ({ observer: o.name, ok: results[i].status === 'fulfilled' }));
  }
}

module.exports = EventBus;
