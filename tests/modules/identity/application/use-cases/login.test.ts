import { beforeEach, describe, expect, spyOn, test } from "bun:test";
import { createIdentityTestKit, TEST_START } from "../../identity-test-kit.ts";

let kit: ReturnType<typeof createIdentityTestKit>;

beforeEach(async () => {
	kit = createIdentityTestKit();
	await kit.registerUser({
		name: "Ana",
		email: "ana@example.com",
		password: "12345678",
		timezone: "America/Sao_Paulo",
		acceptedTerms: true,
	});
});

describe("login (RF-02)", () => {
	test("returns the user, the household and a new session's tokens", async () => {
		const result = await kit.login({
			email: "ana@example.com",
			password: "12345678",
		});

		expect(result.user).toEqual({
			id: "id-2",
			name: "Ana",
			email: "ana@example.com",
		});
		expect(result.household).toEqual({ id: "id-1" });
		expect(result.tokens.refreshToken).toBe("refresh-2");
		expect(
			await kit.tokenSigner.verify(result.tokens.accessToken, TEST_START),
		).toMatchObject({
			userId: "id-2",
			householdId: "id-1",
			sessionId: "id-4",
		});
	});

	test("opens one more session per sign-in, keeping the others (one per device)", async () => {
		await kit.login({ email: "ana@example.com", password: "12345678" });

		const sessions = [...kit.unitOfWork.sessions.sessions.values()];
		expect(sessions).toHaveLength(2);
		expect(sessions.every((s) => s.revokedAt === null)).toBe(true);
		expect(sessions[1]?.refreshTokenHash).toBe("sha256:refresh-2");
	});

	test("matches the email ignoring case and surrounding spaces", async () => {
		const result = await kit.login({
			email: "  ANA@Example.com ",
			password: "12345678",
		});

		expect(result.user.id).toBe("id-2");
	});

	test("fails with invalid_credentials for a wrong password, opening no session", async () => {
		await expect(
			kit.login({ email: "ana@example.com", password: "wrong-pass" }),
		).rejects.toMatchObject({ code: "invalid_credentials" });
		expect(kit.unitOfWork.sessions.sessions.size).toBe(1);
	});

	test("fails the same way for an unknown email", async () => {
		await expect(
			kit.login({ email: "nobody@example.com", password: "12345678" }),
		).rejects.toMatchObject({
			code: "invalid_credentials",
			message: "Email or password is incorrect",
		});
	});

	test("still compares a password when the email is unknown, so timing reveals nothing", async () => {
		const verify = spyOn(kit.passwordHasher, "verify");

		await kit
			.login({ email: "nobody@example.com", password: "12345678" })
			.catch(() => {});

		expect(verify).toHaveBeenCalledTimes(1);
	});
});
