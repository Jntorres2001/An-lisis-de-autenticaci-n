/**
 * CONTRACTS (interfaces) of the system.
 * JavaScript has no "interface" keyword, so they are modeled as abstract classes
 * whose methods throw an error when they are not implemented.
 *
 * I - Interface Segregation: instead of one giant IService
 *     (save/read/pay/notify/report) there are small, specific contracts.
 * D - Dependency Inversion: services depend on THESE contracts,
 *     not on the concrete PostgreSQL classes or the external provider.
 */
const notImpl = (name) => { throw new Error(`${name} not implemented`); };

// ---- Segregated product repositories ----
class IProductReader {        // read only
  async findAll() { notImpl('findAll'); }
  async findById(_id) { notImpl('findById'); }
}
class IProductWriter {        // write only (CRUD)
  async create(_data) { notImpl('create'); }
  async update(_id, _data) { notImpl('update'); }
  async softDelete(_id) { notImpl('softDelete'); }
  async hardDelete(_id) { notImpl('hardDelete'); }
}
class IStockRepository {      // only what the purchase needs from the inventory
  async lockForUpdate(_tx, _productId) { notImpl('lockForUpdate'); }
}

// ---- Other repositories ----
class ICustomerRepository {
  async findAll() { notImpl('findAll'); }
  async findActiveById(_tx, _id) { notImpl('findActiveById'); }
  async findDefaultAddressId(_tx, _customerId) { notImpl('findDefaultAddressId'); }
}
class IOrderRepository {
  async createPending(_tx, _customerId, _addressId) { notImpl('createPending'); }
  async addItem(_tx, _orderId, _productId, _qty, _unitPrice) { notImpl('addItem'); }
  async getTotal(_tx, _orderId) { notImpl('getTotal'); }
  async confirm(_tx, _orderId) { notImpl('confirm'); }
  async findAll() { notImpl('findAll'); }
  async findDetail(_orderId) { notImpl('findDetail'); }
}
class IPaymentRepository {
  async register(_tx, _payment) { notImpl('register'); }
}
class IAuditRepository {
  async write(_entry) { notImpl('write'); }
  async latest(_limit) { notImpl('latest'); }
}

// ---- Purchase service (implemented by the real service and by the Proxy) ----
class IPurchaseService {
  async purchase(_request, _context) { notImpl('purchase'); }
}

// ---- Payments ----
class IPaymentGateway {       // what the APPLICATION expects: pay(amount)
  async pay(_amount, _reference) { notImpl('pay'); }
}
class PaymentMethod {         // O - Open/Closed: each method is an extension
  get code() { return notImpl('code'); }
  async process(_amount, _reference) { notImpl('process'); }
}

// ---- Notifications (L - Liskov) ----
class INotificationChannel {
  async send(_title, _message) { notImpl('send'); }
}

// ---- Observer ----
class IObserver {
  get name() { return this.constructor.name; }
  async update(_eventName, _payload) { notImpl('update'); }
}
class IEventPublisher {
  subscribe(_eventName, _observer) { notImpl('subscribe'); }
  async publish(_eventName, _payload) { notImpl('publish'); }
}

module.exports = {
  IProductReader, IProductWriter, IStockRepository, ICustomerRepository, IOrderRepository,
  IPaymentRepository, IAuditRepository, IPurchaseService, IPaymentGateway, PaymentMethod,
  INotificationChannel, IObserver, IEventPublisher,
};
