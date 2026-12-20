import { beforeEach, describe, expect, test } from "bun:test";
import { getCurrentUser } from "@/modules/identity/application/use-cases/get-current-user.ts";
import { InMemoryHouseholdRepository } from "@/modules/identity/infrastructure/persistence/in-memory-household-repository.ts";
import { InMemoryUserRepository } from "@/modules/identity/infrastructure/persistence/in-memory-user-repository.ts";

const now = Temporal.Instant.from("2026-12-10T12:00:00Z");

let users: InMemoryUserRepository;
let households: InMemoryHouseholdRepository;

beforeEach(async () => {
	users = new InMemoryUserRepository();
	households = new InMemoryHouseholdRepository();
	await users.add({
		id: "u-1",
		name: "Ana",
		email: "ana@example.com",
		passwordHash: "secret-hash",
		termsAcceptedAt: now,
		createdAt: now,
	});
	await households.add({
		id: "h-1",
		name: "Casa da Ana",
		timezone: "America/Sao_Paulo",
		createdAt: now,
	});
	await households.addMember({
		householdId: "h-1",
		userId: "u-1",
		role: "owner",
		joinedAt: now,
	});
});

describe("getCurrentUser (RNF-04)", () => {
	test("returns the profile, the household and the user's role, without the password hash", async () => {
		const result = await getCurrentUser({ users, households })({
			userId: "u-1",
			householdId: "h-1",
		});

		expect(result).toEqual({
			user: { id: "u-1", name: "Ana", email: "ana@example.com" },
			household: {
				id: "h-1",
				name: "Casa da Ana",
				timezone: "America/Sao_Paulo",
				role: "owner",
			},
		});
	});

	test("returns the partner role for an invited member", async () => {
		await users.add({
			id: "u-2",
			name: "Léo",
			email: "leo@example.com",
			passwordHash: "h",
			termsAcceptedAt: now,
			createdAt: now,
		});
		await households.addMember({
			householdId: "h-1",
			userId: "u-2",
			role: "partner",
			joinedAt: now,
		});

		const result = await getCurrentUser({ users, households })({
			userId: "u-2",
			householdId: "h-1",
		});

		expect(result.household.role).toBe("partner");
	});

	test("fails with account_not_found when the account no longer exists", async () => {
		await expect(
			getCurrentUser({ users, households })({
				userId: "gone",
				householdId: "h-1",
			}),
		).rejects.toMatchObject({ code: "account_not_found" });
	});

	test("fails with household_membership_not_found for a household the user is not in", async () => {
		await households.add({
			id: "h-2",
			name: null,
			timezone: "UTC",
			createdAt: now,
		});

		await expect(
			getCurrentUser({ users, households })({
				userId: "u-1",
				householdId: "h-2",
			}),
		).rejects.toMatchObject({ code: "household_membership_not_found" });
	});
});
