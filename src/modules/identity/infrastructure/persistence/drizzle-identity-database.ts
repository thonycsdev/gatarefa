import type { Database } from "../../../../shared/infrastructure/database/database-connection.ts";

/** Either the database itself or an open transaction on it. */
export type DrizzleExecutor =
	| Database
	| Parameters<Parameters<Database["transaction"]>[0]>[0];
