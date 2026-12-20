import type { Household } from "../../domain/household.ts";
import type {
	HouseholdMember,
	HouseholdRole,
} from "../../domain/household-member.ts";

export type Membership = { household: Household; role: HouseholdRole };

export interface HouseholdRepository {
	add(household: Household): Promise<void>;
	addMember(member: HouseholdMember): Promise<void>;
	/** The household the user belongs to; a user belongs to at most one. */
	findHouseholdIdOfUser(userId: string): Promise<string | null>;
	/** The household and the user's role in it, or null when the user is not a member of that household. */
	findMembership(
		householdId: string,
		userId: string,
	): Promise<Membership | null>;
}
