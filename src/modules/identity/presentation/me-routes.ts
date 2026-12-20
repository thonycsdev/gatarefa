import { DomainError } from "../../../shared/domain/domain-error.ts";
import { errorResponse } from "../../../shared/presentation/http/errors.ts";
import type { Route } from "../../../shared/presentation/http/router.ts";
import type { GetCurrentUser } from "../application/use-cases/get-current-user.ts";

/** A valid token whose account or membership is gone no longer identifies anyone. */
const STALE_PRINCIPAL_CODES: ReadonlySet<string> = new Set([
	"account_not_found",
	"household_membership_not_found",
]);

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
						STALE_PRINCIPAL_CODES.has(error.code)
					) {
						return errorResponse(401, error.code, error.message);
					}
					throw error;
				}
			},
		},
	];
}
