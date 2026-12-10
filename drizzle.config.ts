import { defineConfig } from "drizzle-kit";
import { loadConfig } from "./src/shared/infrastructure/config/load-config.ts";

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/modules/*/infrastructure/persistence/schema.ts",
	out: "./drizzle",
	dbCredentials: { url: loadConfig(process.env).databaseUrl },
	strict: true,
	verbose: true,
});
