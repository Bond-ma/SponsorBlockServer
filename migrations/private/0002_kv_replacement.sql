CREATE TABLE IF NOT EXISTS "kv_store" (
	"key" TEXT PRIMARY KEY,
	"value" TEXT NOT NULL,
	"expires_at" INTEGER
);

CREATE INDEX IF NOT EXISTS "kv_store_expires" ON "kv_store" ("expires_at");

CREATE TABLE IF NOT EXISTS "locks" (
	"key" TEXT PRIMARY KEY,
	"token" TEXT NOT NULL,
	"expires_at" INTEGER NOT NULL
);
