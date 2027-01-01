import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // `prisma generate` runs on install, before .env may exist, so do not throw here.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
