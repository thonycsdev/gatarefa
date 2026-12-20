import { beforeEach, describe, expect, test } from "bun:test";
import { registerUser } from "@/modules/identity/application/use-cases/register-user.ts";
import { InMemoryIdentityUnitOfWork } from "@/modules/identity/infrastructure/persistence/in-memory-identity-unit-of-work.ts";
import { Hs256TokenSigner } from "@/modules/identity/infrastructure/security/hs256-token-signer.ts";
import { FixedClock } from "@/shared/infrastructure/clock/fixed-clock.ts";
import { SequentialIdGenerator } from "@/shared/infrastructure/id/sequential-id-generator.ts";
import { FakePasswordHasher } from "../../fake-password-hasher.ts";
import { FakeRefreshTokenGenerator } from "../../fake-refresh-token-generator.ts";

const now = Temporal.Instant.from("2026-12-10T12:00:00Z");
const validInput = {
	name: "Ana",
	email: "Ana@Example.com",
	password: "12345678",
	timezone: "America/Sao_Paulo",
	acceptedTerms: true,
};

let unitOfWork: InMemoryIdentityUnitOfWork;
let register: ReturnType<typeof registerUser>;
const tokenSigner = new Hs256TokenSigner(
	"a-test-secret-that-is-at-least-32-chars",
);

beforeEach(() => {
	unitOfWork = new InMemoryIdentityUnitOfWork();
	register = registerUser({
		passwordHasher: new FakePasswordHasher(),
		refreshTokenGenerator: new FakeRefreshTokenGenerator(),
		tokenSigner,
		unitOfWork,
		clock: new FixedClock(now),
		idGenerator: new SequentialIdGenerator(),
	});
});

describe("registerUser", () => {
	test("creates the user, a household in the given timezone and the owner membership (RF-01, RF-04)", async () => {
		const result = await register(validInput);

		expect(result.user).toEqual({
			id: "id-2",
			name: "Ana",
			email: "ana@example.com",
		});
		expect(result.household).toEqual({
			id: "id-1",
			name: null,
			timezone: "America/Sao_Paulo",
		});
		expect(unitOfWork.households.households.get("id-1")).toEqual({
			id: "id-1",
			name: null,
			timezone: "America/Sao_Paulo",
			createdAt: now,
		});
		expect(unitOfWork.households.members).toEqual([
			{ householdId: "id-1", userId: "id-2", role: "owner", joinedAt: now },
		]);
	});

	test("names the household when a name is given, trimmed", async () => {
		const result = await register({
			...validInput,
			householdName: "  Casa da Ana ",
		});

		expect(result.household.name).toBe("Casa da Ana");
		expect(unitOfWork.households.households.get("id-1")?.name).toBe(
			"Casa da Ana",
		);
	});

	test("stores only the password hash (RNF-02)", async () => {
		await register(validInput);

		const stored = unitOfWork.users.users.get("id-2");
		expect(stored?.passwordHash).toBe("hashed:12345678");
		expect(stored?.passwordHash).not.toBe(validInput.password);
	});

	test("does not expose the password hash in the result", async () => {
		const result = await register(validInput);

		expect(JSON.stringify(result)).not.toContain("hashed");
	});

	test("opens a 30-day session storing only the refresh token hash (RNF-03)", async () => {
		const { tokens } = await register(validInput);

		expect(tokens.tokenType).toBe("Bearer");
		expect(tokens.refreshToken).toBe("refresh-1");
		expect(tokens.refreshTokenExpiresAt).toEqual(now.add({ hours: 720 }));
		expect([...unitOfWork.sessions.sessions.values()]).toEqual([
			{
				id: "id-3",
				userId: "id-2",
				refreshTokenHash: "sha256:refresh-1",
				createdAt: now,
				expiresAt: now.add({ hours: 720 }),
				revokedAt: null,
			},
		]);
	});

	test("returns a 15-minute access token bound to the user, household and session", async () => {
		const { tokens } = await register(validInput);

		expect(tokens.accessTokenExpiresAt).toEqual(now.add({ minutes: 15 }));
		expect(await tokenSigner.verify(tokens.accessToken, now)).toEqual({
			userId: "id-2",
			householdId: "id-1",
			sessionId: "id-3",
			issuedAt: now,
			expiresAt: now.add({ minutes: 15 }),
		});
	});

	test("reports the access token expiry in whole seconds, matching the JWT exp", async () => {
		const register = registerUser({
			passwordHasher: new FakePasswordHasher(),
			refreshTokenGenerator: new FakeRefreshTokenGenerator(),
			tokenSigner,
			unitOfWork,
			clock: new FixedClock(Temporal.Instant.from("2026-12-10T12:00:00.987Z")),
			idGenerator: new SequentialIdGenerator(),
		});

		const { tokens } = await register(validInput);

		expect(tokens.accessTokenExpiresAt).toEqual(
			Temporal.Instant.from("2026-12-10T12:15:00Z"),
		);
	});

	test("rejects an email already registered, ignoring case and spaces (RF-01)", async () => {
		await register(validInput);

		await expect(
			register({ ...validInput, email: "  ANA@example.com " }),
		).rejects.toMatchObject({ code: "email_already_registered" });
	});

	test("stores the moment the terms were accepted (RNF-11)", async () => {
		await register(validInput);

		expect(unitOfWork.users.users.get("id-2")?.termsAcceptedAt).toEqual(now);
	});

	test.each([
		["false", { ...validInput, acceptedTerms: false }],
		["missing", { ...validInput, acceptedTerms: undefined }],
	])("rejects terms %s without writing anything (RNF-11)", async (_, input) => {
		await expect(register(input)).rejects.toMatchObject({
			code: "terms_not_accepted",
		});
		expect(unitOfWork.users.users.size).toBe(0);
	});

	test("rejects a short password without writing anything", async () => {
		await expect(
			register({ ...validInput, password: "1234567" }),
		).rejects.toMatchObject({ code: "password_too_short" });
		expect(unitOfWork.users.users.size).toBe(0);
	});

	test("rejects an invalid timezone without writing anything", async () => {
		await expect(
			register({ ...validInput, timezone: "Mars/Olympus" }),
		).rejects.toMatchObject({ code: "invalid_timezone" });
		expect(unitOfWork.users.users.size).toBe(0);
	});

	test("rolls back the account when the session cannot be stored", async () => {
		unitOfWork.sessions.add = async () => {
			throw new Error("boom");
		};

		await expect(register(validInput)).rejects.toThrow("boom");
		expect(unitOfWork.users.users.size).toBe(0);
		expect(unitOfWork.households.members).toEqual([]);
	});

	test("rolls back the user when a later write fails", async () => {
		unitOfWork.households.addMember = async () => {
			throw new Error("boom");
		};

		await expect(register(validInput)).rejects.toThrow("boom");
		expect(unitOfWork.users.users.size).toBe(0);
		expect(unitOfWork.households.households.size).toBe(0);
	});
});
