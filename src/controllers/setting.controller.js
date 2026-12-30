import prisma from '../config/db.js';

const settingsView = (s) => ({
  deliveryFee: s.deliveryFee,
  pickupLocation: s.pickupLocation,
  telegramUsername: s.telegramUsername,
});
export const getSettings = async (req, res, next) => {
  try {
    const record = await prisma.settings.findUnique({ where: { id: 'store' } });
    if (!record) {
      const err = new Error('Order not found');
      err.status = 404;
      throw err;
    }
    res.json(settingsView(requireRecord(record)));
  } catch (err) {
    return next(err);
  }
};
