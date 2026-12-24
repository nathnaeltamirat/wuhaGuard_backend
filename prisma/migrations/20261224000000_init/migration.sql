CREATE TABLE "admins" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL
);
CREATE TABLE "devices" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "size" TEXT NOT NULL,
    "size_inches" REAL NOT NULL,
    "price" INTEGER,
    "quantity" INTEGER NOT NULL,
    "status" TEXT NOT NULL
);
CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "account_holder_name" TEXT NOT NULL
);
CREATE TABLE "settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "delivery_fee" INTEGER NOT NULL,
    "pickup_location" TEXT NOT NULL,
    "telegram_username" TEXT NOT NULL
);
CREATE TABLE "orders" (
    "order_number" TEXT NOT NULL PRIMARY KEY,
    "customer_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "telegram_username" TEXT,
    "fulfilment" TEXT NOT NULL,
    "city" TEXT,
    "address_details" TEXT,
    "pickup_date" TEXT,
    "installation_help" BOOLEAN NOT NULL,
    "device_id" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "size_inches" REAL NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "delivery_fee" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "payment_method_name" TEXT NOT NULL,
    "account_number" TEXT NOT NULL,
    "account_holder_name" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
CREATE TABLE "order_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "order_number" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "order_history_order_number_fkey" FOREIGN KEY ("order_number") REFERENCES "orders" ("order_number") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "admins_email_key" ON "admins"("email");
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");
CREATE INDEX "orders_status_idx" ON "orders"("status");
CREATE INDEX "order_history_order_number_at_idx" ON "order_history"("order_number", "at");
