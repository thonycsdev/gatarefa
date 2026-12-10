import { describe, expect, test } from "bun:test";
import { healthRoutes } from "@/shared/presentation/http/health.ts";
import { createRouter } from "@/shared/presentation/http/router.ts";

const requestHealth = (database: "up" | "down") =>
	createRouter(healthRoutes({ checkDatabase: async () => database }))(
		new Request("http://localhost/v1/health"),
	);

describe("GET /v1/health", () => {
	test("answers 200 when the database is up", async () => {
		const response = await requestHealth("up");

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			status: "up",
			checks: { database: "up" },
		});
	});

	test("answers 503 when the database is down", async () => {
		const response = await requestHealth("down");

		expect(response.status).toBe(503);
		expect(await response.json()).toEqual({
			status: "down",
			checks: { database: "down" },
		});
	});
});
