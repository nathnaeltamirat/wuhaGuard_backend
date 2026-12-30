import prisma from '../config/db.js';
import { parse } from '../utils/validate.js';

const historyView = (h) => ({ status: h.status, at: h.at.toISOString() });

const makeNumber = () =>
  'WG-' +
  Array.from(
    { length: 8 },
    () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)],
  ).join('');
const includeHistory = { history: { orderBy: [{ at: 'asc' }, { id: 'asc' }] } };
export const createOrder = async (req, res, next) => {
  try {
    const b = parse(v.order, req.body);
    let order;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        order = await prisma.$transaction(async (tx) => {
          const device = requireRecord(
            await tx.device.findUnique({ where: { id: b.deviceId } }),
          );
          if (
            device.status !== 'available' ||
            device.price === null ||
            device.quantity < b.quantity
          ) {
            const err = new Error('OUT_OF_STOCK');
            err.status = 409;
          }
          const payment = requireRecord(
            await tx.paymentMethod.findUnique({
              where: { id: b.paymentMethodId },
            }),
          );
          const settings = requireRecord(
            await tx.settings.findUnique({ where: { id: 'store' } }),
          );
          const deliveryFee =
            b.fulfilment === 'delivery' ? settings.deliveryFee : 0;
          const total = device.price * b.quantity + deliveryFee;
          if (total > 2147483647) {
            const err = new Error('Order total is too large.');
            err.status = 400;
            throw err;
          }

          return tx.order.create({
            data: {
              orderNumber: makeNumber(),
              customerName: b.customer.fullName,
              phone: b.customer.phone,
              telegramUsername: b.customer.telegramUsername || null,
              fulfilment: b.fulfilment,
              city: b.address?.city || null,
              addressDetails: b.address?.details || null,
              pickupDate: b.pickupDate,
              installationHelp: b.installationHelp,
              deviceId: device.id,
              size: device.size,
              sizeInches: device.sizeInches,
              quantity: b.quantity,
              unitPrice: device.price,
              deliveryFee,
              total,
              paymentMethodName: payment.name,
              accountNumber: payment.accountNumber,
              accountHolderName: payment.accountHolderName,
              note: b.note,
              status: 'pending_verification',
              history: { create: { status: 'pending_verification' } },
            },
          });
        });
        break;
      } catch (err) {
        if (err.code !== 'P2002' || attempt === 4) {
          const error = new Error('Order number conflict');
          error.status = 409;
          throw error;
        }
      }
    }
    res.status(201).json({
      orderNumber: order.orderNumber,
      status: order.status,
      unitPrice: order.unitPrice,
      deliveryFee: order.deliveryFee,
      total: order.total,
      paymentMethod: {
        name: order.paymentMethodName,
        accountNumber: order.accountNumber,
        accountHolderName: order.accountHolderName,
      },
      createdAt: order.createdAt.toISOString(),
    });
  } catch (err) {
    return next(err);
  }
};
export const trackOrder = async (req, res, next) => {
  try {
    const b = parse(
      v.z.object({ orderNumber: v.text, phone: v.phone }).strict(),
      req.body,
    );
    const record = await prisma.order.findFirst({
      where: { orderNumber: b.orderNumber, phone: b.phone },
      include: includeHistory,
    });
    if (!record) {
      const err = new Error('Order not found');
      err.status = 404;
      throw err;
    }

    res.json({
      orderNumber: record.orderNumber,
      status: record.status,
      fulfilment: record.fulfilment,
      size: record.size,
      quantity: record.quantity,
      history: record.history.map(historyView),
    });
  } catch (err) {
    return next(err);
  }
};
