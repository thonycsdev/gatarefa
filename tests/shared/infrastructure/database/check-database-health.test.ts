import { expect, test } from "bun:test";
import { checkDatabaseHealth } from "@/shared/infrastructure/database/check-database-health.ts";
import { createDatabase } from "@/shared/infrastructure/database/database-connection.ts";

// The "up" case needs a running database and is covered by the integration suite (#6).
test("reports down instead of throwing when the database is unreachable", async () => {
	const database = createDatabase("postgres://nobody:nothing@127.0.0.1:1/none");

	expect(await checkDatabaseHealth(database)).toBe("down");
});
