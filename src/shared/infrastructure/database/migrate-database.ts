import { migrate } from "drizzle-orm/bun-sql/migrator";
import { loadConfig } from "../config/load-config.ts";
import { createDatabase, type Database } from "./database-connection.ts";

const MIGRATIONS_FOLDER = new URL("../../../../drizzle", import.meta.url)
	.pathname;

/**
 * Applies the committed SQL migrations in order. Migrations already applied
 * are skipped, so running it twice is safe (RNF-27).
 */
export async function migrateDatabase(database: Database): Promise<void> {
	await migrate(database, { migrationsFolder: MIGRATIONS_FOLDER });
}

if (import.meta.main) {
	const database = createDatabase(loadConfig(Bun.env).databaseUrl);
	await migrateDatabase(database);
	await database.$client.close();
	console.log("Migrations applied");
}
