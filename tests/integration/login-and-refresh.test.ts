import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { logOut } from "@/modules/identity/application/use-cases/log-out.ts";
import { login } from "@/modules/identity/application/use-cases/login.ts";
import { refreshSession } from "@/modules/identity/application/use-cases/refresh-session.ts";
import { registerUser } from "@/modules/identity/application/use-cases/register-user.ts";
import { DrizzleIdentityUnitOfWork } from "@/modules/identity/infrastructure/persistence/drizzle-identity-unit-of-work.ts";
import {
	householdMembers,
	households,
	retiredRefreshTokens,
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
const refreshTokenGenerator = new RandomRefreshTokenGenerator();
const dependencies = {
	passwordHasher: new BunPasswordHasher(),
	refreshTokenGenerator,
	tokenSigner: new Hs256TokenSigner(loadConfig(Bun.env).jwtSecret),
	unitOfWork: new DrizzleIdentityUnitOfWork(database),
	clock: new SystemClock(),
	idGenerator: new UuidV7IdGenerator(),
};
const register = registerUser(dependencies);
const signIn = login(dependencies);
const refresh = refreshSession(dependencies);
const signOut = logOut(dependencies);

const email = `login-${Bun.randomUUIDv7()}@integration.test`;
let userId: string;

beforeAll(async () => {
	await migrateDatabase(database);
	({
		user: { id: userId },
	} = await register({
		name: "Ana",
		email,
		password: "12345678",
		timezone: "UTC",
		acceptedTerms: true,
	}));
});

afterAll(async () => {
	const memberships = await database
		.select({ householdId: householdMembers.householdId })
		.from(householdMembers)
		.where(eq(householdMembers.userId, userId));
	await database.delete(users).where(eq(users.id, userId));
	await database.delete(households).where(
		inArray(
			households.id,
			memberships.map((m) => m.householdId),
		),
	);
	await database.$client.close();
});

const sessionOf = async (refreshToken: string) => {
	const [row] = await database
		.select()
		.from(sessions)
		.where(
			eq(sessions.refreshTokenHash, refreshTokenGenerator.hash(refreshToken)),
		);
	return row;
};

describe("login, refresh and logout against PostgreSQL", () => {
	test("login verifies the bcrypt hash and stores a new session", async () => {
		const { tokens } = await signIn({ email, password: "12345678" });

		expect((await sessionOf(tokens.refreshToken))?.userId).toBe(userId);
		await expect(
			signIn({ email, password: "wrong-pass" }),
		).rejects.toMatchObject({
			code: "invalid_credentials",
		});
	});

	test("refresh rotates the token and records the retired hash", async () => {
		const { tokens } = await signIn({ email, password: "12345678" });
		const before = await sessionOf(tokens.refreshToken);

		const { tokens: next } = await refresh({
			refreshToken: tokens.refreshToken,
		});

		expect(await sessionOf(tokens.refreshToken)).toBeUndefined();
		expect((await sessionOf(next.refreshToken))?.id).toBe(before?.id ?? "");
		const retired = await database
			.select()
			.from(retiredRefreshTokens)
			.where(
				eq(
					retiredRefreshTokens.tokenHash,
					refreshTokenGenerator.hash(tokens.refreshToken),
				),
			);
		expect(retired).toEqual([
			expect.objectContaining({ sessionId: before?.id }),
		]);
	});

	test("reusing a retired token revokes the session in the database", async () => {
		const { tokens } = await signIn({ email, password: "12345678" });
		const { tokens: next } = await refresh({
			refreshToken: tokens.refreshToken,
		});

		await expect(
			refresh({ refreshToken: tokens.refreshToken }),
		).rejects.toMatchObject({
			code: "invalid_refresh_token",
		});

		expect((await sessionOf(next.refreshToken))?.revokedAt).toBeInstanceOf(
			Date,
		);
		await expect(
			refresh({ refreshToken: next.refreshToken }),
		).rejects.toMatchObject({
			code: "invalid_refresh_token",
		});
	});

	test("two concurrent refreshes of one token: exactly one succeeds", async () => {
		const { tokens } = await signIn({ email, password: "12345678" });

		const results = await Promise.allSettled([
			refresh({ refreshToken: tokens.refreshToken }),
			refresh({ refreshToken: tokens.refreshToken }),
		]);

		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		const rejected = results.find((r) => r.status === "rejected");
		expect(rejected?.reason).toMatchObject({ code: "invalid_refresh_token" });
	});

	test("logout revokes only that session, and repeating it is harmless", async () => {
		const { tokens } = await signIn({ email, password: "12345678" });
		const { tokens: other } = await signIn({ email, password: "12345678" });

		await signOut({ refreshToken: tokens.refreshToken });
		const revokedAt = (await sessionOf(tokens.refreshToken))?.revokedAt;
		await signOut({ refreshToken: tokens.refreshToken });

		expect(revokedAt).toBeInstanceOf(Date);
		expect((await sessionOf(tokens.refreshToken))?.revokedAt).toEqual(
			revokedAt ?? null,
		);
		await expect(
			refresh({ refreshToken: tokens.refreshToken }),
		).rejects.toMatchObject({ code: "invalid_refresh_token" });
		expect((await sessionOf(other.refreshToken))?.revokedAt).toBeNull();
		await expect(
			refresh({ refreshToken: other.refreshToken }),
		).resolves.toBeDefined();
	});
});
