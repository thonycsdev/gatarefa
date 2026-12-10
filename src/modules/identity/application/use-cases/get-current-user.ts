import { DomainError } from "../../../../shared/domain/domain-error.ts";
import type { UserRepository } from "../ports/user-repository.ts";

export type CurrentUser = {
	user: { id: string; name: string; email: string };
	household: { id: string };
};

export type GetCurrentUser = (principal: {
	userId: string;
	householdId: string;
}) => Promise<CurrentUser>;

/** The profile of the signed-in user. Fails when the account no longer exists although its token is still valid. */
export function getCurrentUser(dependencies: {
	users: UserRepository;
}): GetCurrentUser {
	return async ({ userId, householdId }) => {
		const user = await dependencies.users.findById(userId);
		if (!user) {
			throw new DomainError(
				"account_not_found",
				"The account no longer exists",
			);
		}
		return {
			user: { id: user.id, name: user.name, email: user.email },
			household: { id: householdId },
		};
	};
}
