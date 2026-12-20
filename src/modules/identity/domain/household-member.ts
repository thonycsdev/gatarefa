export type HouseholdRole = "owner" | "partner";

/** Links a user to a household. The model supports N members; the MVP limit of 2 is enforced by use cases (RN-13). */
export type HouseholdMember = {
	readonly householdId: string;
	readonly userId: string;
	readonly role: HouseholdRole;
	readonly joinedAt: Temporal.Instant;
};
