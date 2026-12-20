import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { registerUser } from "@/modules/identity/application/use-cases/register-user.ts";
import { DrizzleHouseholdRepository } from "@/modules/identity/infrastructure/persistence/drizzle-household-repository.ts";
import { DrizzleIdentityUnitOfWork } from "@/modules/identity/infrastructure/persistence/drizzle-identity-unit-of-work.ts";
import { DrizzleUserRepository } from "@/modules/identity/infrastructure/persistence/drizzle-user-repository.ts";
import {
	householdMembers,
	households,
	sessions,
	users,
} from "@/modules/identity/infrastructure/persistence/schema.ts";
import { BunPasswordHasher } from "@/modules/identity/infrastructure/security/bun-password-hasher.ts";
import { Hs256TokenSigner } from "@/modules/identity/infrastructure/security/hs256-token-signer.ts";
import { RandomRefreshTokenGenerator } from "@/modules/identity/infrastructure/security/random-refresh-token-generator.ts";
import { SystemClock } from "@/shared/infrastructure/clock/system-clock.ts";
import { loadConfig } from "@/shared/infrastructure/config/load-config.ts";
import { createDatabase } from "@/shared/infrastructure/database/database-connection.ts";
import { migrateDatabase } from "@/shared/infrastructure/database/migrate-database.ts";
import { UuidV7IdGenerator } from "@/shared/infrastructure/id/uuid-v7-id-generator.ts";

// Needs the database from `docker compose up -d`.
const database = createDatabase(loadConfig(Bun.env).databaseUrl);
const unitOfWork = new DrizzleIdentityUnitOfWork(database);
const passwordHasher = new BunPasswordHasher();
const register = registerUser({
	passwordHasher,
	refreshTokenGenerator: new RandomRefreshTokenGenerator(),
	tokenSigner: new Hs256TokenSigner(loadConfig(Bun.env).jwtSecret),
	unitOfWork,
	clock: new SystemClock(),
	idGenerator: new UuidV7IdGenerator(),
});

const runId = Bun.randomUUIDv7();
const emailFor = (label: string) => `${label}-${runId}@integration.test`;
const createdHouseholds: string[] = [];

beforeAll(async () => {
	await migrateDatabase(database);
});

afterAll(async () => {
	await database
		.delete(users)
		.where(
			inArray(
				users.email,
				["ana", "race", "rollback", "duplicate", "session", "membership"].map(
					emailFor,
				),
			),
		);
	if (createdHouseholds.length > 0) {
		await database
			.delete(households)
			.where(inArray(households.id, createdHouseholds));
	}
	await database.$client.close();
});

describe("register user against PostgreSQL", () => {
	test("persists user, household and owner, with a bcrypt hash that verifies", async () => {
		const result = await register({
			name: "Ana",
			email: emailFor("ana").toUpperCase(),
			password: "12345678",
			timezone: "America/Sao_Paulo",
			acceptedTerms: true,
			householdName: "Casa da Ana",
		});
		createdHouseholds.push(result.household.id);

		const [household] = await database
			.select()
			.from(households)
			.where(eq(households.id, result.household.id));
		expect(household?.name).toBe("Casa da Ana");

		const [user] = await database
			.select()
			.from(users)
			.where(eq(users.id, result.user.id));
		expect(user?.email).toBe(emailFor("ana"));
		expect(user?.termsAcceptedAt).toBeInstanceOf(Date);
		expect(user?.passwordHash).toStartWith("$2b$12$");
		expect(
			await passwordHasher.verify("12345678", user?.passwordHash ?? ""),
		).toBe(true);
		expect(
			await passwordHasher.verify("wrong-pass", user?.passwordHash ?? ""),
		).toBe(false);

		const members = await database
			.select()
			.from(householdMembers)
			.where(eq(householdMembers.userId, result.user.id));
		expect(members).toEqual([
			expect.objectContaining({
				householdId: result.household.id,
				role: "owner",
			}),
		]);
	});

	test("finds the household and role of a member, scoped by household (RNF-04)", async () => {
		const result = await register({
			name: "Membership",
			email: emailFor("membership"),
			password: "12345678",
			timezone: "America/Sao_Paulo",
			acceptedTerms: true,
		});
		createdHouseholds.push(result.household.id);
		const repository = new DrizzleHouseholdRepository(database);

		expect(
			await repository.findMembership(result.household.id, result.user.id),
		).toEqual({
			household: {
				id: result.household.id,
				name: null,
				timezone: "America/Sao_Paulo",
				createdAt: expect.any(Temporal.Instant),
			},
			role: "owner",
		});
		expect(
			await repository.findMembership(Bun.randomUUIDv7(), result.user.id),
		).toBeNull();
	});

	test("stores the session with the SHA-256 of the refresh token, never the token", async () => {
		const result = await register({
			name: "Session",
			email: emailFor("session"),
			password: "12345678",
			timezone: "UTC",
			acceptedTerms: true,
		});
		createdHouseholds.push(result.household.id);

		const rows = await database
			.select()
			.from(sessions)
			.where(eq(sessions.userId, result.user.id));
		expect(rows).toHaveLength(1);
		expect(rows[0]?.refreshTokenHash).toBe(
			new Bun.CryptoHasher("sha256")
				.update(result.tokens.refreshToken)
				.digest("hex"),
		);
		expect(JSON.stringify(rows)).not.toContain(result.tokens.refreshToken);
		expect(rows[0]?.revokedAt).toBeNull();
	});

	test("maps the unique email constraint to email_already_registered (concurrent signup)", async () => {
		const input = {
			name: "Race",
			email: emailFor("race"),
			password: "12345678",
			timezone: "UTC",
			acceptedTerms: true,
		};
		const results = await Promise.allSettled([
			register(input),
			register(input),
		]);

		const fulfilled = results.filter((r) => r.status === "fulfilled");
		const rejected = results.filter((r) => r.status === "rejected");
		expect(fulfilled).toHaveLength(1);
		expect(rejected).toHaveLength(1);
		expect(rejected[0]?.reason).toMatchObject({
			code: "email_already_registered",
		});
		for (const result of fulfilled) {
			createdHouseholds.push(result.value.household.id);
		}
	});

	test("the repository maps a duplicate insert to email_already_registered", async () => {
		const repository = new DrizzleUserRepository(database);
		const user = {
			id: Bun.randomUUIDv7(),
			name: "Duplicate",
			email: emailFor("duplicate"),
			passwordHash: "x",
			termsAcceptedAt: Temporal.Now.instant(),
			createdAt: Temporal.Now.instant(),
		};
		await repository.add(user);

		await expect(
			repository.add({ ...user, id: Bun.randomUUIDv7() }),
		).rejects.toMatchObject({ code: "email_already_registered" });
	});

	test("rolls back every write when one fails inside the unit of work", async () => {
		const email = emailFor("rollback");
		const householdId = Bun.randomUUIDv7();

		const attempt = unitOfWork.run(
			async ({ users: userRepository, households: householdRepository }) => {
				await userRepository.add({
					id: Bun.randomUUIDv7(),
					name: "Rollback",
					email,
					passwordHash: "x",
					termsAcceptedAt: Temporal.Now.instant(),
					createdAt: Temporal.Now.instant(),
				});
				await householdRepository.add({
					id: householdId,
					name: null,
					timezone: "UTC",
					createdAt: Temporal.Now.instant(),
				});
				throw new Error("abort");
			},
		);

		await expect(attempt).rejects.toThrow("abort");
		await attempt.catch(() => {});
		expect(
			await database.select().from(users).where(eq(users.email, email)),
		).toEqual([]);
		expect(
			await database
				.select()
				.from(households)
				.where(eq(households.id, householdId)),
		).toEqual([]);
	});
});
