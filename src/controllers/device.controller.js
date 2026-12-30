import prisma from "../config/db.js";

const publicDevice = (d) => ({
  id: d.id,
  size: d.size,
  sizeInches: d.sizeInches,
  price: d.price,
  status: d.status,
  inStock: d.status === 'available' && d.quantity > 0,
});

export const getDevice = async (req, res, next) => {
  try {
    const devices = await prisma.device.findMany({
      orderBy: [{ sizeInches: 'asc' }, { id: 'asc' }],
    });
    res.json({ devices: devices.map(publicDevice) });
  } catch (err) {
    return next(err);
  }
};
