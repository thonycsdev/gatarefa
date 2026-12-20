import { describe, expect, test } from "bun:test";
import { getCurrentUser } from "@/modules/identity/application/use-cases/get-current-user.ts";
import { InMemoryUserRepository } from "@/modules/identity/infrastructure/persistence/in-memory-user-repository.ts";

describe("getCurrentUser", () => {
	test("returns the profile and household of the signed-in user, without the password hash", async () => {
		const users = new InMemoryUserRepository();
		await users.add({
			id: "u-1",
			name: "Ana",
			email: "ana@example.com",
			passwordHash: "secret-hash",
			termsAcceptedAt: Temporal.Instant.from("2026-12-10T12:00:00Z"),
			createdAt: Temporal.Instant.from("2026-12-10T12:00:00Z"),
		});

		const result = await getCurrentUser({ users })({
			userId: "u-1",
			householdId: "h-1",
		});

		expect(result).toEqual({
			user: { id: "u-1", name: "Ana", email: "ana@example.com" },
			household: { id: "h-1" },
		});
	});

	test("fails with account_not_found when the account no longer exists", async () => {
		await expect(
			getCurrentUser({ users: new InMemoryUserRepository() })({
				userId: "gone",
				householdId: "h-1",
			}),
		).rejects.toMatchObject({ code: "account_not_found" });
	});
});
