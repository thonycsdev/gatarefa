import { errorResponse } from "./errors.ts";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type RouteHandler = (request: Request) => Response | Promise<Response>;

export type Route = {
	method: HttpMethod;
	path: string;
	handler: RouteHandler;
};

export type Router = (request: Request) => Promise<Response>;

export const API_PREFIX = "/v1";

export function createRouter(routes: readonly Route[]): Router {
	const table = new Map<string, RouteHandler>();
	for (const route of routes) {
		table.set(routeKey(route.method, API_PREFIX + route.path), route.handler);
	}

	return async (request) => {
		const { pathname } = new URL(request.url);
		const handler = table.get(routeKey(request.method, pathname));

		if (!handler) {
			return errorResponse(404, "not_found", "Route not found");
		}

		try {
			return await handler(request);
		} catch {
			return errorResponse(500, "internal_error", "Internal server error");
		}
	};
}

function routeKey(method: string, path: string): string {
	return `${method} ${path}`;
}
