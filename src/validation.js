const { z } = require('zod');

const text = z.string().trim().min(1).max(250);
const money = z.number().int().min(0).max(10000000);
const phone = z.string().trim().regex(/^0[79]\d{8}$/, 'Use a 10-digit Ethiopian mobile number.');
const username = z.string().trim().regex(/^@?[a-zA-Z0-9_]{5,32}$/).transform(v => v.replace(/^@/, ''));
const device = z.object({
  size: text, sizeInches: z.number().positive().max(100),
  price: money.positive().nullable(), quantity: z.number().int().min(0).max(1000000),
  status: z.enum(['available', 'price_on_request', 'coming_soon'])
}).strict().superRefine((v, ctx) => {
  if (v.status === 'available' && v.price === null)
    ctx.addIssue({ code: 'custom', path: ['price'], message: 'Available devices require a price.' });
});
const payment = z.object({ name: text, accountNumber: text, accountHolderName: text }).strict();
const settings = z.object({ deliveryFee: money, pickupLocation: text, telegramUsername: username }).strict();
const statuses = ['pending_verification', 'confirmed', 'out_for_delivery', 'ready_for_pickup', 'completed', 'cancelled'];
const order = z.object({
  deviceId: text, quantity: z.number().int().min(1).max(1000),
  fulfilment: z.enum(['delivery', 'pickup']),
  customer: z.object({ fullName: text, phone, telegramUsername: username.nullish() }).strict(),
  address: z.object({ city: text, details: text }).strict().nullable(),
  pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
    const d = new Date(v + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  }).nullable(),
  installationHelp: z.boolean(), paymentMethodId: text, note: z.string().trim().max(2000).default('')
}).strict().superRefine((v, ctx) => {
  if (v.fulfilment === 'delivery' && !v.address)
    ctx.addIssue({ code: 'custom', path: ['address'], message: 'Delivery requires an address.' });
  if (v.fulfilment === 'delivery' && v.pickupDate)
    ctx.addIssue({ code: 'custom', path: ['pickupDate'], message: 'Delivery cannot have a pickup date.' });
  if (v.fulfilment === 'pickup' && !v.pickupDate)
    ctx.addIssue({ code: 'custom', path: ['pickupDate'], message: 'Pickup requires a date.' });
  if (v.fulfilment === 'pickup' && v.address)
    ctx.addIssue({ code: 'custom', path: ['address'], message: 'Pickup cannot have a delivery address.' });
});
module.exports = { text, phone, device, payment, settings, order, statuses, z };
