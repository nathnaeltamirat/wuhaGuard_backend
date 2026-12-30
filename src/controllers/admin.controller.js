import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { parse } from '../utils/validate.js';
import prisma from '../config/db.js';

const detailView = (o) => ({
  orderNumber: o.orderNumber,
  status: o.status,
  customer: {
    fullName: o.customerName,
    phone: o.phone,
    telegramUsername: o.telegramUsername,
  },
  fulfilment: o.fulfilment,
  address: o.city ? { city: o.city, details: o.addressDetails } : null,
  pickupDate: o.pickupDate,
  installationHelp: o.installationHelp,
  size: o.size,
  quantity: o.quantity,
  unitPrice: o.unitPrice,
  deliveryFee: o.deliveryFee,
  total: o.total,
  paymentMethod: {
    name: o.paymentMethodName,
    accountNumber: o.accountNumber,
    accountHolderName: o.accountHolderName,
  },
  note: o.note,
  history: o.history.map(historyView),
});
const transitions = {
  pending_verification: ['confirmed', 'cancelled'],
  confirmed: ['out_for_delivery', 'ready_for_pickup', 'cancelled'],
  out_for_delivery: ['completed', 'cancelled'],
  ready_for_pickup: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};
const listView = (o) => ({
  orderNumber: o.orderNumber,
  createdAt: o.createdAt.toISOString(),
  customerName: o.customerName,
  size: o.size,
  quantity: o.quantity,
  total: o.total,
  status: o.status,
});
const historyView = (h) => ({ status: h.status, at: h.at.toISOString() });

export const adminLoginHandler = async (req, res, next) => {
  try {
    const b = parse(
      v.z
        .object({
          email: v.z.string().trim().email().max(254),
          password: v.z.string().min(1).max(128),
        })
        .strict(),
      req.body,
    );
    const admin = await prisma.admin.findUnique({
      where: { email: b.email.toLowerCase() },
    });
    if (!admin || !(await bcrypt.compare(b.password, admin.passwordHash))) {
      const err = new Error('Invalid credential');
      err.status = 401;
      throw err;
    }

    const token = jwt.sign({}, secret, {
      subject: admin.id,
      expiresIn: '12h',
      algorithm: 'HS256',
    });
    res.json({
      token,
      expiresAt: new Date(jwt.decode(token).exp * 1000).toISOString(),
    });
  } catch (err) {
    return next(err);
  }
};
export const adminGetOrder = async (req, res, next) => {
  try {
    const q = parse(
      v.z
        .object({
          status: v.z.enum(v.statuses).optional(),
          search: v.z.string().trim().max(100).optional(),
          page: v.z.coerce.number().int().min(1).max(100000).default(1),
          limit: v.z.coerce.number().int().min(1).max(100).default(20),
        })
        .strict(),
      req.query,
    );
    const where = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.search
        ? {
            OR: [
              { orderNumber: { contains: q.search } },
              { phone: { contains: q.search } },
              { customerName: { contains: q.search } },
            ],
          }
        : {}),
    };
    const [orders, total, groups] = await prisma.$transaction([
      prisma.order.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { orderNumber: 'desc' }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      prisma.order.count({ where }),
      prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(v.statuses.map((s) => [s, 0]));
    for (const g of groups) counts[g.status] = g._count._all;
    res.json({
      orders: orders.map(listView),
      counts,
      page: q.page,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    });
  } catch (err) {
    return next(err);
  }
};

export const adminGetOrderNumber = async (req, res, next) => {
  try {
    const o = requireRecord(
      await prisma.order.findUnique({
        where: { orderNumber: req.params.orderNumber },
        include: includeHistory,
      }),
    );
    res.json(detailView(o));
  } catch (err) {
    return next(err);
  }
};
export const adminOrderUpdate = async (req, res, next) => {
  try {
    const { status } = parse(
      v.z.object({ status: v.z.enum(v.statuses) }).strict(),
      req.body,
    );
    const result = await prisma.$transaction(async (tx) => {
      const o = requireRecord(
        await tx.order.findUnique({
          where: { orderNumber: req.params.orderNumber },
        }),
      );
      if (
        !transitions[o.status]?.includes(status) ||
        (status === 'out_for_delivery' && o.fulfilment !== 'delivery') ||
        (status === 'ready_for_pickup' && o.fulfilment !== 'pickup')
      ) {
        const err = new Error('Invalid status');
        err.status = 409;
        throw err;
      }
      const changed = await tx.order.updateMany({
        where: { orderNumber: o.orderNumber, status: o.status },
        data: { status },
      });
      if (changed.count !== 1) {
        const err = new Error('Invalid status');
        err.status = 409;
        throw err;
      }
      if (status === 'confirmed') {
        const stock = await tx.device.updateMany({
          where: {
            id: o.deviceId,
            status: 'available',
            quantity: { gte: o.quantity },
          },
          data: { quantity: { decrement: o.quantity } },
        });
        if (stock.count !== 1) {
          const err = new Error('Out of stock');
          err.status = 409;
          throw err;
        }
      }
      if (status === 'cancelled' && o.status !== 'pending_verification') {
        const stock = await tx.device.updateMany({
          where: { id: o.deviceId },
          data: { quantity: { increment: o.quantity } },
        });
        if (stock.count !== 1) {
          const err = new Error('Invalid status');
          err.status = 409;
          throw err;
        }
      }
      await tx.orderHistory.create({
        data: { orderNumber: o.orderNumber, status },
      });
      return tx.order.findUnique({ where: { orderNumber: o.orderNumber } });
    });
    res.json({
      orderNumber: result.orderNumber,
      status: result.status,
      updatedAt: result.updatedAt.toISOString(),
    });
  } catch (err) {
    return next(err);
  }
};
export const adminGetDevice = async (req, res, next) => {
  try {
    res.json({
      devices: await prisma.device.findMany({
        orderBy: [{ sizeInches: 'asc' }, { id: 'asc' }],
      }),
    });
  } catch (err) {
    return next(err);
  }
};
export const adminCreateDevice = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(await prisma.device.create({ data: parse(v.device, req.body) }));
  } catch (err) {
    return next(err);
  }
};
export const adminUpdateDevice = async (req, res, next) => {
  try {
    res.json(
      await prisma.device.update({
        where: { id: req.params.id },
        data: parse(v.device, req.body),
      }),
    );
  } catch (err) {
    return next(err);
  }
};
export const admindeleteDevice = async (req, res, next) => {
  try {
    await prisma.$transaction(async (tx) => {
      requireRecord(
        await tx.device.findUnique({ where: { id: req.params.id } }),
      );
      const active = await tx.order.count({
        where: {
          deviceId: req.params.id,
          status: { in: ['confirmed', 'out_for_delivery', 'ready_for_pickup'] },
        },
      });
      if (active) {
        const err = new Error(409, 'Device has active confirmed orders.');
        throw err;
      }

      await tx.device.delete({ where: { id: req.params.id } });
    });
    res.status(204).end();
  } catch (err) {
    return next(err);
  }
};
export const adminAddPayment = async (req, res, next) => {
  try {
    res
      .status(201)
      .json(
        await prisma.paymentMethod.create({ data: parse(v.payment, req.body) }),
      );
  } catch (err) {
    return next(err);
  }
};
export const adminEditPayment = async (req, res, next) => {
  try {
    res.json(
      await prisma.paymentMethod.update({
        where: { id: req.params.id },
        data: parse(v.payment, req.body),
      }),
    );
  } catch (err) {
    return next(err);
  }
};
export const adminDeletePayment = async (req, res, next) => {
  try {
    await prisma.paymentMethod.delete({ where: { id: req.params.id } });
    res.status(204).end();
  } catch (err) {
    return next(err);
  }
};
export const adminSettings = async (req, res, next) => {
  try {
    const data = parse(v.settings, req.body);
    res.json(
      await prisma.settings.upsert({
        where: { id: 'store' },
        create: { id: 'store', ...data },
        update: data,
      }),
    );
  } catch (err) {
    return next(err);
  }
};
