import { sql } from "drizzle-orm";
import type { Database } from "./database-connection.ts";

/** Reports whether the database answers a trivial query. Never throws. */
export async function checkDatabaseHealth(
	database: Database,
): Promise<"up" | "down"> {
	try {
		await database.execute(sql`select 1`);
		return "up";
	} catch {
		return "down";
	}
}
