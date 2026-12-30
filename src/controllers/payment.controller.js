import prisma from "../config/db.js";

const paymentView = (p) => ({
  name: p.name,
  accountNumber: p.accountNumber,
  accountHolderName: p.accountHolderName,
});
export const getPayments = async (req, res, next) => {
  try {
    const methods = await prisma.paymentMethod.findMany({
      orderBy: { name: 'asc' },
    });
    res.json({
      paymentMethods: methods.map((m) => ({ id: m.id, ...paymentView(m) })),
    });
  } catch (err) {
    return next(err);
  }
};
