# WuhaGuard backend

Express API, Prisma SQLite database, and a local admin console.

## Open the admin console on Windows

Double-click **start-admin.cmd** in this folder. It starts the server and opens the hosted console in your browser. Keep the terminal window open while using it.

The local configuration uses port 3001. The console is at http://127.0.0.1:3001/admin-ui/ and Swagger is at http://127.0.0.1:3001/docs/.

Do not open `public/index.html` directly. The console needs the running API server.

The seeded admin email and password are in the local `.env` file under `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The password is hashed in the database.

## First-time setup

Install Node.js 20 or later, then run these commands from this folder.

```powershell
npm.cmd install
Copy-Item .env.example .env
# Edit .env and set a unique JWT_SECRET of at least 32 characters.
# Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) to seed an admin.
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
.\start-admin.cmd
```

Set `SEED_DEMO=true` in `.env` only if you want example devices and payment data. Replace demo payment details and store settings before using the store. Existing admin passwords are not overwritten by seeding.

## Development

```powershell
npm.cmd run dev
npm.cmd test
```

The API is under `/api/v1`. Admin routes require a bearer token from `POST /api/v1/admin/login`. The console keeps the token in memory and requires sign-in again after refresh.

The server binds to loopback for local use. For deployment, configure a production host, HTTPS, persistent storage, backups, a strong JWT secret and allowed frontend origins. SQLite is intended for a single server instance.
