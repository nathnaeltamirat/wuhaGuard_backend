require('dotenv').config();
const { createApp } = require('./app');
const { PrismaClient } = require('@prisma/client');
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || secret.startsWith('replace-with-')) {
  console.error('Set JWT_SECRET to a unique value of at least 32 characters.');
  process.exit(1);
}
const prisma = new PrismaClient();
const app = createApp(prisma, secret);
const server = app.listen(Number(process.env.PORT || 3000), '127.0.0.1', () => {
  console.log(`WuhaGuard API listening on port ${server.address().port}`);
  console.log(`Swagger UI: http://127.0.0.1:${server.address().port}/docs/`);
});
function shutdown() {
  server.close(async () => { await prisma.$disconnect(); process.exit(0); });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
