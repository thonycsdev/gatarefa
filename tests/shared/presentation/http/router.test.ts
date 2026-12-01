import { describe, expect, test } from "bun:test";
import { createRouter } from "@/shared/presentation/http/router.ts";

const router = createRouter([
	{ method: "GET", path: "/ping", handler: () => Response.json({ ok: true }) },
	{
		method: "GET",
		path: "/boom",
		handler: () => {
			throw new Error("secret internals");
		},
	},
]);

const request = (method: string, path: string) =>
	new Request(`http://localhost${path}`, { method });

describe("createRouter", () => {
	test("dispatches a known route under the /v1 prefix", async () => {
		const response = await router(request("GET", "/v1/ping"));

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ ok: true });
	});

	test("returns 404 in the standard error format for an unknown route", async () => {
		const response = await router(request("GET", "/v1/missing"));

		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			error: { code: "not_found", message: "Route not found" },
		});
	});

	test("returns 404 for a known path without the /v1 prefix", async () => {
		const response = await router(request("GET", "/ping"));

		expect(response.status).toBe(404);
	});

	test("returns 404 for a wrong method on a known path", async () => {
		const response = await router(request("POST", "/v1/ping"));

		expect(response.status).toBe(404);
	});

	test("returns 500 with a generic message when a handler throws", async () => {
		const response = await router(request("GET", "/v1/boom"));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({
			error: { code: "internal_error", message: "Internal server error" },
		});
	});
});
