import type { Household } from "../../domain/household.ts";
import type { HouseholdMember } from "../../domain/household-member.ts";

export interface HouseholdRepository {
	add(household: Household): Promise<void>;
	addMember(member: HouseholdMember): Promise<void>;
	/** The household the user belongs to; a user belongs to at most one. */
	findHouseholdIdOfUser(userId: string): Promise<string | null>;
}
