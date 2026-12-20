import { DomainError } from "../../../../shared/domain/domain-error.ts";
import type { HouseholdRole } from "../../domain/household-member.ts";
import type { HouseholdRepository } from "../ports/household-repository.ts";
import type { UserRepository } from "../ports/user-repository.ts";

export type CurrentUser = {
	user: { id: string; name: string; email: string };
	household: {
		id: string;
		name: string | null;
		timezone: string;
		role: HouseholdRole;
	};
};

export type GetCurrentUser = (principal: {
	userId: string;
	householdId: string;
}) => Promise<CurrentUser>;

/**
 * The profile of the signed-in user and their household. The household comes
 * from the token, never from the request (RNF-04). Fails when the account or
 * the membership no longer exists although the token is still valid.
 */
export function getCurrentUser(dependencies: {
	users: UserRepository;
	households: HouseholdRepository;
}): GetCurrentUser {
	return async ({ userId, householdId }) => {
		const [user, membership] = await Promise.all([
			dependencies.users.findById(userId),
			dependencies.households.findMembership(householdId, userId),
		]);
		if (!user) {
			throw new DomainError(
				"account_not_found",
				"The account no longer exists",
			);
		}
		if (!membership) {
			throw new DomainError(
				"household_membership_not_found",
				"The user is no longer a member of this household",
			);
		}
		const { household, role } = membership;
		return {
			user: { id: user.id, name: user.name, email: user.email },
			household: {
				id: household.id,
				name: household.name,
				timezone: household.timezone,
				role,
			},
		};
	};
}
