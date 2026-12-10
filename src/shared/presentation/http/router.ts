import { errorResponse } from "./errors.ts";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Who is calling, taken from a verified access token. `householdId` scopes every query (RNF-04). */
export type Principal = {
	userId: string;
	householdId: string;
	sessionId: string;
};

/** Resolves the caller of a request, or null when it carries no valid credentials. */
export type Authenticator = (request: Request) => Promise<Principal | null>;

type HandlerResult = Response | Promise<Response>;

export type PublicRoute = {
	method: HttpMethod;
	path: string;
	/** Opts out of authentication. Every other route requires a valid Bearer token. */
	public: true;
	handler: (request: Request) => HandlerResult;
};

export type AuthenticatedRoute = {
	method: HttpMethod;
	path: string;
	public?: false;
	handler: (request: Request, principal: Principal) => HandlerResult;
};

export type Route = PublicRoute | AuthenticatedRoute;

export type Router = (request: Request) => Promise<Response>;

export const API_PREFIX = "/v1";

/**
 * Routes are authenticated by default (RNF-03): a route runs without a
 * principal only when it declares `public: true`.
 */
export function createRouter(
	routes: readonly Route[],
	options: { authenticate?: Authenticator } = {},
): Router {
	const table = new Map<string, Route>();
	for (const route of routes) {
		if (!route.public && !options.authenticate) {
			throw new Error(
				`${route.method} ${route.path} requires authentication but no authenticator was given`,
			);
		}
		table.set(routeKey(route.method, API_PREFIX + route.path), route);
	}

	return async (request) => {
		const { pathname } = new URL(request.url);
		const route = table.get(routeKey(request.method, pathname));

		if (!route) {
			return errorResponse(404, "not_found", "Route not found");
		}

		try {
			if (route.public) return await route.handler(request);

			const principal = await options.authenticate?.(request);
			if (!principal) return unauthorized();
			return await route.handler(request, principal);
		} catch {
			return errorResponse(500, "internal_error", "Internal server error");
		}
	};
}

/** 401 with the challenge RFC 6750 asks for, so clients know to refresh or sign in again. */
function unauthorized(): Response {
	const response = errorResponse(
		401,
		"unauthorized",
		"A valid Bearer access token is required",
	);
	response.headers.set("WWW-Authenticate", 'Bearer realm="gatarefa"');
	return response;
}

function routeKey(method: string, path: string): string {
	return `${method} ${path}`;
}
