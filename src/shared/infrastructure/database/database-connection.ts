import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";

/** Seconds to wait for a connection before failing, so an unreachable database never hangs a request. */
const CONNECTION_TIMEOUT_SECONDS = 5;

export function createDatabase(databaseUrl: string) {
	const client = new SQL(databaseUrl, {
		connectionTimeout: CONNECTION_TIMEOUT_SECONDS,
	});
	return drizzle({ client });
}

export type Database = ReturnType<typeof createDatabase>;
