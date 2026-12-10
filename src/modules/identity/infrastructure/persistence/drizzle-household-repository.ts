import { eq } from "drizzle-orm";
import type { HouseholdRepository } from "../../application/ports/household-repository.ts";
import type { Household } from "../../domain/household.ts";
import type { HouseholdMember } from "../../domain/household-member.ts";
import type { DrizzleExecutor } from "./drizzle-identity-database.ts";
import { toDate } from "./instant-mapping.ts";
import { householdMembers, households } from "./schema.ts";

export class DrizzleHouseholdRepository implements HouseholdRepository {
	constructor(private readonly database: DrizzleExecutor) {}

	async add(household: Household): Promise<void> {
		await this.database
			.insert(households)
			.values({ ...household, createdAt: toDate(household.createdAt) });
	}

	async addMember(member: HouseholdMember): Promise<void> {
		await this.database
			.insert(householdMembers)
			.values({ ...member, joinedAt: toDate(member.joinedAt) });
	}

	async findHouseholdIdOfUser(userId: string): Promise<string | null> {
		const [row] = await this.database
			.select({ householdId: householdMembers.householdId })
			.from(householdMembers)
			.where(eq(householdMembers.userId, userId))
			.limit(1);
		return row?.householdId ?? null;
	}
}
