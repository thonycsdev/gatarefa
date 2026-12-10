import type { Route } from "./router.ts";

export type HealthStatus = "up" | "down";

/** `GET /v1/health`: 200 when every dependency is up, 503 otherwise. */
export function healthRoutes(dependencies: {
	checkDatabase: () => Promise<HealthStatus>;
}): readonly Route[] {
	return [
		{
			method: "GET",
			path: "/health",
			public: true,
			handler: async () => {
				const database = await dependencies.checkDatabase();
				const status: HealthStatus = database === "up" ? "up" : "down";
				return Response.json(
					{ status, checks: { database } },
					{ status: status === "up" ? 200 : 503 },
				);
			},
		},
	];
}
