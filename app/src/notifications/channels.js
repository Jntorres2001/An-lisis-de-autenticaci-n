const fs = require('fs');
const path = require('path');
const { INotificationChannel } = require('../contracts');

/**
 * L - LISKOV SUBSTITUTION
 * Both classes fulfill INotificationChannel.send(title, message) with the same expected
 * behavior (they deliver the message and resolve the promise). NotificationObserver works the
 * same with either of them: switch with the variable NOTIFICATION_CHANNEL=console|file.
 */
class ConsoleNotification extends INotificationChannel {
  constructor(logger = console) { super(); this.logger = logger; }
  async send(title, message) {
    this.logger.log(`[NOTIFICATION console] ${title}: ${message}`);
    return { channel: 'console', delivered: true };
  }
}

class FileNotification extends INotificationChannel {
  constructor(dir) { super(); this.file = path.join(dir, 'notifications.log'); fs.mkdirSync(dir, { recursive: true }); }
  async send(title, message) {
    await fs.promises.appendFile(this.file, `${new Date().toISOString()} | ${title} | ${message}\n`);
    return { channel: 'file', delivered: true };
  }
}

module.exports = { ConsoleNotification, FileNotification };
