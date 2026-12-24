const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { randomInt } = require('node:crypto');
const swaggerUi = require('swagger-ui-express');
const path = require('node:path');
const v = require('./validation');
const { ApiError, notFound, invalidStatus, parse } = require('./errors');
const { openapi } = require('./openapi');

const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const paymentView = p => ({ name: p.name, accountNumber: p.accountNumber, accountHolderName: p.accountHolderName });
const publicDevice = d => ({ id: d.id, size: d.size, sizeInches: d.sizeInches, price: d.price, status: d.status, inStock: d.status === 'available' && d.quantity > 0 });
const settingsView = s => ({ deliveryFee: s.deliveryFee, pickupLocation: s.pickupLocation, telegramUsername: s.telegramUsername });
const historyView = h => ({ status: h.status, at: h.at.toISOString() });
const detailView = o => ({
  orderNumber: o.orderNumber, status: o.status,
  customer: { fullName: o.customerName, phone: o.phone, telegramUsername: o.telegramUsername },
  fulfilment: o.fulfilment, address: o.city ? { city: o.city, details: o.addressDetails } : null,
  pickupDate: o.pickupDate, installationHelp: o.installationHelp, size: o.size,
  quantity: o.quantity, unitPrice: o.unitPrice, deliveryFee: o.deliveryFee, total: o.total,
  paymentMethod: { name: o.paymentMethodName, accountNumber: o.accountNumber, accountHolderName: o.accountHolderName },
  note: o.note, history: o.history.map(historyView)
});
const listView = o => ({ orderNumber: o.orderNumber, createdAt: o.createdAt.toISOString(), customerName: o.customerName, size: o.size, quantity: o.quantity, total: o.total, status: o.status });
const makeNumber = () => 'WG-' + Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
const outOfStock = () => new ApiError(409, 'OUT_OF_STOCK', 'This device is unavailable in the requested quantity.');
const unauthorized = () => new ApiError(401, 'UNAUTHORIZED', 'Invalid or expired credentials.');
const requireRecord = record => { if (!record) throw notFound(); return record; };
const includeHistory = { history: { orderBy: [{ at: 'asc' }, { id: 'asc' }] } };
const transitions = {
  pending_verification: ['confirmed', 'cancelled'],
  confirmed: ['out_for_delivery', 'ready_for_pickup', 'cancelled'],
  out_for_delivery: ['completed', 'cancelled'],
  ready_for_pickup: ['completed', 'cancelled'], completed: [], cancelled: []
};
function limiter(max) {
  return rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Try again later.' } }) });
}
function createApp(prisma, secret) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));
  const origins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:3000').split(',').map(s => s.trim());
  app.use(cors({ origin: (origin, cb) => cb(null, !origin || origins.includes(origin)) }));
  app.use(express.json({ limit: '32kb' }));
  app.get('/health', (_req, res) => res.json({ service: 'wuhaguard-api', status: 'ok' }));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  app.get('/openapi.json', (_req, res) => res.json(openapi));
  app.use('/admin-ui', express.static(path.join(__dirname, '../public')));
  app.get('/', (_req, res) => res.redirect('/admin-ui/'));
  const api = express.Router();
  app.use('/api/v1', api);

  api.get('/devices', asyncRoute(async (_req, res) => {
    const devices = await prisma.device.findMany({ orderBy: [{ sizeInches: 'asc' }, { id: 'asc' }] });
    res.json({ devices: devices.map(publicDevice) });
  }));
  api.get('/payment-methods', asyncRoute(async (_req, res) => {
    const methods = await prisma.paymentMethod.findMany({ orderBy: { name: 'asc' } });
    res.json({ paymentMethods: methods.map(m => ({ id: m.id, ...paymentView(m) })) });
  }));
  api.get('/settings', asyncRoute(async (_req, res) => {
    res.json(settingsView(requireRecord(await prisma.settings.findUnique({ where: { id: 'store' } }))));
  }));
  api.post('/orders', asyncRoute(async (req, res) => {
    const b = parse(v.order, req.body);
    let order;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        order = await prisma.$transaction(async tx => {
          const device = requireRecord(await tx.device.findUnique({ where: { id: b.deviceId } }));
          if (device.status !== 'available' || device.price === null || device.quantity < b.quantity) throw outOfStock();
          const payment = requireRecord(await tx.paymentMethod.findUnique({ where: { id: b.paymentMethodId } }));
          const settings = requireRecord(await tx.settings.findUnique({ where: { id: 'store' } }));
          const deliveryFee = b.fulfilment === 'delivery' ? settings.deliveryFee : 0;
          const total = device.price * b.quantity + deliveryFee;
          if (total > 2147483647) throw new ApiError(400, 'VALIDATION_ERROR', 'Order total is too large.');
          return tx.order.create({ data: {
            orderNumber: makeNumber(), customerName: b.customer.fullName, phone: b.customer.phone,
            telegramUsername: b.customer.telegramUsername || null, fulfilment: b.fulfilment,
            city: b.address?.city || null, addressDetails: b.address?.details || null, pickupDate: b.pickupDate,
            installationHelp: b.installationHelp, deviceId: device.id, size: device.size, sizeInches: device.sizeInches,
            quantity: b.quantity, unitPrice: device.price, deliveryFee, total,
            paymentMethodName: payment.name, accountNumber: payment.accountNumber, accountHolderName: payment.accountHolderName,
            note: b.note, status: 'pending_verification', history: { create: { status: 'pending_verification' } }
          } });
        });
        break;
      } catch (err) {
        if (err.code !== 'P2002' || attempt === 4) throw err;
      }
    }
    res.status(201).json({ orderNumber: order.orderNumber, status: order.status, unitPrice: order.unitPrice,
      deliveryFee: order.deliveryFee, total: order.total,
      paymentMethod: { name: order.paymentMethodName, accountNumber: order.accountNumber, accountHolderName: order.accountHolderName },
      createdAt: order.createdAt.toISOString() });
  }));
  api.post('/orders/track', limiter(30), asyncRoute(async (req, res) => {
    const b = parse(v.z.object({ orderNumber: v.text, phone: v.phone }).strict(), req.body);
    const o = requireRecord(await prisma.order.findFirst({ where: { orderNumber: b.orderNumber, phone: b.phone }, include: includeHistory }));
    res.json({ orderNumber: o.orderNumber, status: o.status, fulfilment: o.fulfilment, size: o.size, quantity: o.quantity, history: o.history.map(historyView) });
  }));
  api.post('/admin/login', limiter(10), asyncRoute(async (req, res) => {
    const b = parse(v.z.object({ email: v.z.string().trim().email().max(254), password: v.z.string().min(1).max(128) }).strict(), req.body);
    const admin = await prisma.admin.findUnique({ where: { email: b.email.toLowerCase() } });
    if (!admin || !await bcrypt.compare(b.password, admin.passwordHash)) throw unauthorized();
    const token = jwt.sign({}, secret, { subject: admin.id, expiresIn: '12h', algorithm: 'HS256' });
    res.json({ token, expiresAt: new Date(jwt.decode(token).exp * 1000).toISOString() });
  }));
  api.use('/admin', asyncRoute(async (req, _res, next) => {
    const match = /^Bearer ([^ ]+)$/.exec(req.headers.authorization || '');
    if (!match) throw unauthorized();
    let payload;
    try { payload = jwt.verify(match[1], secret, { algorithms: ['HS256'] }); } catch { throw unauthorized(); }
    if (!payload.sub || !await prisma.admin.findUnique({ where: { id: payload.sub } })) throw unauthorized();
    next();
  }));
  api.get('/admin/orders', asyncRoute(async (req, res) => {
    const q = parse(v.z.object({
      status: v.z.enum(v.statuses).optional(), search: v.z.string().trim().max(100).optional(),
      page: v.z.coerce.number().int().min(1).max(100000).default(1),
      limit: v.z.coerce.number().int().min(1).max(100).default(20)
    }).strict(), req.query);
    const where = { ...(q.status ? { status: q.status } : {}), ...(q.search ? { OR: [
      { orderNumber: { contains: q.search } }, { phone: { contains: q.search } }, { customerName: { contains: q.search } }
    ] } : {}) };
    const [orders, total, groups] = await prisma.$transaction([
      prisma.order.findMany({ where, orderBy: [{ createdAt: 'desc' }, { orderNumber: 'desc' }], skip: (q.page - 1) * q.limit, take: q.limit }),
      prisma.order.count({ where }), prisma.order.groupBy({ by: ['status'], _count: { _all: true } })
    ]);
    const counts = Object.fromEntries(v.statuses.map(s => [s, 0]));
    for (const g of groups) counts[g.status] = g._count._all;
    res.json({ orders: orders.map(listView), counts, page: q.page, totalPages: Math.max(1, Math.ceil(total / q.limit)) });
  }));
  api.get('/admin/orders/:orderNumber', asyncRoute(async (req, res) => {
    const o = requireRecord(await prisma.order.findUnique({ where: { orderNumber: req.params.orderNumber }, include: includeHistory }));
    res.json(detailView(o));
  }));
  api.patch('/admin/orders/:orderNumber/status', asyncRoute(async (req, res) => {
    const { status } = parse(v.z.object({ status: v.z.enum(v.statuses) }).strict(), req.body);
    const result = await prisma.$transaction(async tx => {
      const o = requireRecord(await tx.order.findUnique({ where: { orderNumber: req.params.orderNumber } }));
      if (!transitions[o.status]?.includes(status) ||
          (status === 'out_for_delivery' && o.fulfilment !== 'delivery') ||
          (status === 'ready_for_pickup' && o.fulfilment !== 'pickup')) throw invalidStatus();
      const changed = await tx.order.updateMany({ where: { orderNumber: o.orderNumber, status: o.status }, data: { status } });
      if (changed.count !== 1) throw invalidStatus();
      if (status === 'confirmed') {
        const stock = await tx.device.updateMany({ where: { id: o.deviceId, status: 'available', quantity: { gte: o.quantity } }, data: { quantity: { decrement: o.quantity } } });
        if (stock.count !== 1) throw outOfStock();
      }
      if (status === 'cancelled' && o.status !== 'pending_verification') {
        const stock = await tx.device.updateMany({ where: { id: o.deviceId }, data: { quantity: { increment: o.quantity } } });
        if (stock.count !== 1) throw invalidStatus();
      }
      await tx.orderHistory.create({ data: { orderNumber: o.orderNumber, status } });
      return tx.order.findUnique({ where: { orderNumber: o.orderNumber } });
    });
    res.json({ orderNumber: result.orderNumber, status: result.status, updatedAt: result.updatedAt.toISOString() });
  }));
  api.get('/admin/devices', asyncRoute(async (_req, res) => {
    res.json({ devices: await prisma.device.findMany({ orderBy: [{ sizeInches: 'asc' }, { id: 'asc' }] }) });
  }));
  api.post('/admin/devices', asyncRoute(async (req, res) => {
    res.status(201).json(await prisma.device.create({ data: parse(v.device, req.body) }));
  }));
  api.put('/admin/devices/:id', asyncRoute(async (req, res) => {
    res.json(await prisma.device.update({ where: { id: req.params.id }, data: parse(v.device, req.body) }));
  }));
  api.delete('/admin/devices/:id', asyncRoute(async (req, res) => {
    await prisma.$transaction(async tx => {
      requireRecord(await tx.device.findUnique({ where: { id: req.params.id } }));
      const active = await tx.order.count({ where: { deviceId: req.params.id, status: { in: ['confirmed', 'out_for_delivery', 'ready_for_pickup'] } } });
      if (active) throw new ApiError(409, 'INVALID_STATUS', 'Device has active confirmed orders.');
      await tx.device.delete({ where: { id: req.params.id } });
    });
    res.status(204).end();
  }));
  api.post('/admin/payment-methods', asyncRoute(async (req, res) => {
    res.status(201).json(await prisma.paymentMethod.create({ data: parse(v.payment, req.body) }));
  }));
  api.put('/admin/payment-methods/:id', asyncRoute(async (req, res) => {
    res.json(await prisma.paymentMethod.update({ where: { id: req.params.id }, data: parse(v.payment, req.body) }));
  }));
  api.delete('/admin/payment-methods/:id', asyncRoute(async (req, res) => {
    await prisma.paymentMethod.delete({ where: { id: req.params.id } });
    res.status(204).end();
  }));
  api.put('/admin/settings', asyncRoute(async (req, res) => {
    const data = parse(v.settings, req.body);
    res.json(settingsView(await prisma.settings.upsert({ where: { id: 'store' }, create: { id: 'store', ...data }, update: data })));
  }));
  app.use((_req, _res, next) => next(notFound()));
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') err = new ApiError(400, 'VALIDATION_ERROR', 'Invalid JSON.', { body: 'Provide valid JSON.' });
    if (err.type === 'entity.too.large') err = new ApiError(400, 'VALIDATION_ERROR', 'Request is too large.');
    if (err.code === 'P2025') err = notFound();
    if (err.code === 'P2034' || err.code === 'P1008') err = new ApiError(409, 'INVALID_STATUS', 'Concurrent update. Please retry.');
    if (!(err instanceof ApiError)) {
      console.error(err);
      err = new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
    }
    res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) } });
  });
  return app;
}
module.exports = { createApp };
