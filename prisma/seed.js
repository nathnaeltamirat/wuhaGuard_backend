import 'dotenv/config';
import bcrypt from 'bcryptjs';
import prisma from '../src/config/db.js';

async function main() {
  await prisma.settings.upsert({
    where: { id: 'store' },
    update: {},
    create: {
      id: 'store',
      deliveryFee: 300,
      pickupLocation: 'Campus lab',
      telegramUsername: 'your_telegram',
    },
  });
  if (process.env.ADMIN_EMAIL || process.env.ADMIN_PASSWORD) {
    if (
      !process.env.ADMIN_EMAIL ||
      !process.env.ADMIN_PASSWORD ||
      process.env.ADMIN_PASSWORD.length < 12
    )
      throw new Error(
        'Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).',
      );
    const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
    await prisma.admin.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
      },
    });
  }
  if (process.env.SEED_DEMO === 'true') {
    await prisma.device.upsert({
      where: { id: 'dev_1' },
      update: {},
      create: {
        id: 'dev_1',
        size: '1/2 inch',
        sizeInches: 0.5,
        price: 13600,
        quantity: 3,
        status: 'available',
      },
    });
    await prisma.device.upsert({
      where: { id: 'dev_2' },
      update: {},
      create: {
        id: 'dev_2',
        size: '3/4 inch',
        sizeInches: 0.75,
        price: null,
        quantity: 0,
        status: 'price_on_request',
      },
    });
    await prisma.paymentMethod.upsert({
      where: { id: 'pm_1' },
      update: {},
      create: {
        id: 'pm_1',
        name: 'Telebirr',
        accountNumber: '0900000000',
        accountHolderName: 'Demo Account',
      },
    });
  }
}
main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
