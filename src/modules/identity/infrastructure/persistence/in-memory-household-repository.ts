import type {
	HouseholdRepository,
	Membership,
} from "../../application/ports/household-repository.ts";
import type { Household } from "../../domain/household.ts";
import type { HouseholdMember } from "../../domain/household-member.ts";

export class InMemoryHouseholdRepository implements HouseholdRepository {
	readonly households = new Map<string, Household>();
	readonly members: HouseholdMember[] = [];

	async add(household: Household): Promise<void> {
		this.households.set(household.id, household);
	}

	async addMember(member: HouseholdMember): Promise<void> {
		this.members.push(member);
	}

	async findHouseholdIdOfUser(userId: string): Promise<string | null> {
		return this.members.find((m) => m.userId === userId)?.householdId ?? null;
	}

	async findMembership(
		householdId: string,
		userId: string,
	): Promise<Membership | null> {
		const member = this.members.find(
			(m) => m.householdId === householdId && m.userId === userId,
		);
		const household = this.households.get(householdId);
		return member && household ? { household, role: member.role } : null;
	}
}
