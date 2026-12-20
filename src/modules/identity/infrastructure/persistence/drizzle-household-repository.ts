import { and, eq } from "drizzle-orm";
import type {
	HouseholdRepository,
	Membership,
} from "../../application/ports/household-repository.ts";
import type { Household } from "../../domain/household.ts";
import type { HouseholdMember } from "../../domain/household-member.ts";
import type { DrizzleExecutor } from "./drizzle-identity-database.ts";
import { toDate, toInstant } from "./instant-mapping.ts";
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

	async findMembership(
		householdId: string,
		userId: string,
	): Promise<Membership | null> {
		const [row] = await this.database
			.select({ household: households, role: householdMembers.role })
			.from(householdMembers)
			.innerJoin(households, eq(households.id, householdMembers.householdId))
			.where(
				and(
					eq(householdMembers.householdId, householdId),
					eq(householdMembers.userId, userId),
				),
			)
			.limit(1);
		if (!row) return null;
		return {
			household: {
				...row.household,
				createdAt: toInstant(row.household.createdAt),
			},
			role: row.role,
		};
	}
}
