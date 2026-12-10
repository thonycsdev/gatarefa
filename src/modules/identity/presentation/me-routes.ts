import { DomainError } from "../../../shared/domain/domain-error.ts";
import { errorResponse } from "../../../shared/presentation/http/errors.ts";
import type { Route } from "../../../shared/presentation/http/router.ts";
import type { GetCurrentUser } from "../application/use-cases/get-current-user.ts";

export function meRoutes(dependencies: {
	getCurrentUser: GetCurrentUser;
}): readonly Route[] {
	return [
		{
			method: "GET",
			path: "/me",
			handler: async (_request, principal) => {
				try {
					return Response.json(await dependencies.getCurrentUser(principal));
				} catch (error) {
					if (
						error instanceof DomainError &&
						error.code === "account_not_found"
					) {
						return errorResponse(401, error.code, error.message);
					}
					throw error;
				}
			},
		},
	];
}
