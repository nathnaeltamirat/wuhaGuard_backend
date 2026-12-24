const string = { type: 'string' };
const integer = { type: 'integer', minimum: 0 };
const boolean = { type: 'boolean' };
const nullable = s => ({ ...s, nullable: true });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const ref = name => ({ $ref: '#/components/schemas/' + name });
const array = items => ({ type: 'array', items });
const statuses = ['pending_verification', 'confirmed', 'out_for_delivery', 'ready_for_pickup', 'completed', 'cancelled'];
const schemas = {
  Error: object({ error: object({ code: string, message: string, fields: { type: 'object', additionalProperties: string } }, ['code', 'message']) }),
  DeviceInput: object({ size: string, sizeInches: { type: 'number', minimum: 0.01 }, price: nullable(integer), quantity: integer,
    status: { type: 'string', enum: ['available', 'price_on_request', 'coming_soon'] } }),
  PaymentInput: object({ name: string, accountNumber: string, accountHolderName: string }),
  Settings: object({ deliveryFee: integer, pickupLocation: string, telegramUsername: string }),
  Login: object({ email: { type: 'string', format: 'email' }, password: { type: 'string', format: 'password' } }),
  OrderInput: object({
    deviceId: string, quantity: { type: 'integer', minimum: 1 }, fulfilment: { type: 'string', enum: ['delivery', 'pickup'] },
    customer: object({ fullName: string, phone: string, telegramUsername: nullable(string) }, ['fullName', 'phone']),
    address: nullable(object({ city: string, details: string })),
    pickupDate: nullable({ type: 'string', format: 'date' }), installationHelp: boolean, paymentMethodId: string, note: string
  }, ['deviceId', 'quantity', 'fulfilment', 'customer', 'address', 'pickupDate', 'installationHelp', 'paymentMethodId']),
  Tracking: object({ orderNumber: string, phone: string }),
  StatusInput: object({ status: { type: 'string', enum: statuses } }),
  Device: object({ id: string, size: string, sizeInches: { type: 'number' }, price: nullable(integer), quantity: integer, status: string }),
  Payment: object({ id: string, name: string, accountNumber: string, accountHolderName: string })
};
const paths = {};
function route(path, method, summary, { body, response, status = 200, admin = false, params = [] } = {}) {
  const operation = { summary, tags: [admin ? 'Admin' : 'Store'], security: admin ? [{ bearerAuth: [] }] : [],
    responses: { [status]: { description: 'Success', ...(response ? { content: { 'application/json': { schema: response } } } : {}) },
      default: { description: 'Error', content: { 'application/json': { schema: ref('Error') } } } } };
  if (body) operation.requestBody = { required: true, content: { 'application/json': { schema: ref(body) } } };
  if (params.length) operation.parameters = params;
  (paths[path] ||= {})[method] = operation;
}
const pathParam = name => ({ name, in: 'path', required: true, schema: string });
route('/devices', 'get', 'List devices', { response: object({ devices: array(object({ id: string, size: string, sizeInches: { type: 'number' }, price: nullable(integer), status: string, inStock: boolean })) }) });
route('/payment-methods', 'get', 'List payment methods', { response: object({ paymentMethods: array(ref('Payment')) }) });
route('/settings', 'get', 'Get store settings', { response: ref('Settings') });
route('/orders', 'post', 'Place an order', { body: 'OrderInput', status: 201, response: object({ orderNumber: string, status: string, unitPrice: integer, deliveryFee: integer, total: integer, paymentMethod: ref('PaymentInput'), createdAt: string }) });
route('/orders/track', 'post', 'Track an order', { body: 'Tracking', response: { type: 'object' } });
route('/admin/login', 'post', 'Admin login', { body: 'Login', response: object({ token: string, expiresAt: string }) });
route('/admin/orders', 'get', 'List orders', { admin: true, response: { type: 'object' }, params: [
  { name: 'status', in: 'query', schema: { type: 'string', enum: statuses } },
  { name: 'search', in: 'query', schema: string },
  { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } }
] });
route('/admin/orders/{orderNumber}', 'get', 'Get order details', { admin: true, params: [pathParam('orderNumber')], response: { type: 'object' } });
route('/admin/orders/{orderNumber}/status', 'patch', 'Change order status', { admin: true, body: 'StatusInput', params: [pathParam('orderNumber')], response: object({ orderNumber: string, status: string, updatedAt: string }) });
route('/admin/devices', 'get', 'List devices with stock', { admin: true, response: object({ devices: array(ref('Device')) }) });
route('/admin/devices', 'post', 'Create device', { admin: true, body: 'DeviceInput', status: 201, response: ref('Device') });
route('/admin/devices/{id}', 'put', 'Update device', { admin: true, body: 'DeviceInput', params: [pathParam('id')], response: ref('Device') });
route('/admin/devices/{id}', 'delete', 'Delete device', { admin: true, params: [pathParam('id')], status: 204 });
route('/admin/payment-methods', 'post', 'Create payment method', { admin: true, body: 'PaymentInput', status: 201, response: ref('Payment') });
route('/admin/payment-methods/{id}', 'put', 'Update payment method', { admin: true, body: 'PaymentInput', params: [pathParam('id')], response: ref('Payment') });
route('/admin/payment-methods/{id}', 'delete', 'Delete payment method', { admin: true, params: [pathParam('id')], status: 204 });
route('/admin/settings', 'put', 'Update store settings', { admin: true, body: 'Settings', response: ref('Settings') });
module.exports.openapi = { openapi: '3.0.3', info: { title: 'WuhaGuard API', version: '1.0.0' },
  servers: [{ url: '/api/v1' }], paths, components: { schemas, securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } } };
