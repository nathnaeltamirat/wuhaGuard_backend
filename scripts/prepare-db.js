require('dotenv').config();
const fs = require('node:fs');
const path = require('node:path');
const url = process.env.DATABASE_URL;
if (!url?.startsWith('file:')) throw new Error('Set DATABASE_URL to a SQLite file URL.');
const file = path.resolve(__dirname, '../prisma', url.slice(5).split('?')[0]);
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.closeSync(fs.openSync(file, 'a'));
