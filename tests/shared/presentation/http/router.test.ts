import { describe, expect, test } from "bun:test";
import { createRouter } from "@/shared/presentation/http/router.ts";

const router = createRouter([
	{
		method: "GET",
		path: "/ping",
		public: true,
		handler: () => Response.json({ ok: true }),
	},
	{
		method: "GET",
		path: "/boom",
		public: true,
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

describe("createRouter authentication (RNF-03)", () => {
	const principal = { userId: "u-1", householdId: "h-1", sessionId: "s-1" };
	const authenticated = createRouter(
		[
			{
				method: "GET",
				path: "/private",
				handler: (_request, caller) => Response.json(caller),
			},
		],
		{
			authenticate: async (req) =>
				req.headers.get("authorization") === "Bearer good" ? principal : null,
		},
	);
	const get = (authorization?: string) =>
		authenticated(
			new Request("http://localhost/v1/private", {
				headers: authorization ? { authorization } : {},
			}),
		);

	test("passes the principal to the handler of an authenticated route", async () => {
		const response = await get("Bearer good");

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual(principal);
	});

	test.each([
		["no Authorization header", undefined],
		["invalid credentials", "Bearer bad"],
	])("answers 401 with a Bearer challenge for %s", async (_, authorization) => {
		const response = await get(authorization);

		expect(response.status).toBe(401);
		expect(response.headers.get("www-authenticate")).toBe(
			'Bearer realm="gatarefa"',
		);
		expect(await response.json()).toEqual({
			error: {
				code: "unauthorized",
				message: "A valid Bearer access token is required",
			},
		});
	});

	test("never calls the handler without a principal", async () => {
		let called = false;
		const guarded = createRouter(
			[
				{
					method: "GET",
					path: "/private",
					handler: () => {
						called = true;
						return new Response();
					},
				},
			],
			{ authenticate: async () => null },
		);

		await guarded(new Request("http://localhost/v1/private"));

		expect(called).toBe(false);
	});

	test("routes are authenticated by default: a route not marked public needs an authenticator", () => {
		expect(() =>
			createRouter([
				{ method: "GET", path: "/private", handler: () => new Response() },
			]),
		).toThrow("GET /private requires authentication");
	});

	test("answers 500 when the authenticator itself fails", async () => {
		const failing = createRouter(
			[{ method: "GET", path: "/private", handler: () => new Response() }],
			{
				authenticate: async () => {
					throw new Error("boom");
				},
			},
		);

		const response = await failing(new Request("http://localhost/v1/private"));

		expect(response.status).toBe(500);
	});
});
