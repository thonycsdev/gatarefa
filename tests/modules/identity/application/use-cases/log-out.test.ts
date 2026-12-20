import { beforeEach, describe, expect, test } from "bun:test";
import type { SessionTokens } from "@/modules/identity/application/issue-session.ts";
import { createIdentityTestKit, TEST_START } from "../../identity-test-kit.ts";

let kit: ReturnType<typeof createIdentityTestKit>;
let tokens: SessionTokens;

beforeEach(async () => {
	kit = createIdentityTestKit();
	({ tokens } = await kit.registerUser({
		name: "Ana",
		email: "ana@example.com",
		password: "12345678",
		timezone: "America/Sao_Paulo",
		acceptedTerms: true,
	}));
});

const sessionAt = (id: string) => kit.unitOfWork.sessions.sessions.get(id);

describe("logOut (RF-02, RNF-03)", () => {
	test("revokes the session of the refresh token", async () => {
		kit.clock.advance({ minutes: 5 });

		await kit.logOut({ refreshToken: tokens.refreshToken });

		expect(sessionAt("id-3")?.revokedAt).toEqual(
			TEST_START.add({ minutes: 5 }),
		);
	});

	test("the refresh token no longer refreshes afterwards", async () => {
		await kit.logOut({ refreshToken: tokens.refreshToken });

		await expect(
			kit.refreshSession({ refreshToken: tokens.refreshToken }),
		).rejects.toMatchObject({ code: "invalid_refresh_token" });
	});

	test("leaves the user's other sessions working", async () => {
		const other = await kit.login({
			email: "ana@example.com",
			password: "12345678",
		});

		await kit.logOut({ refreshToken: tokens.refreshToken });

		expect(sessionAt("id-4")?.revokedAt).toBeNull();
		await expect(
			kit.refreshSession({ refreshToken: other.tokens.refreshToken }),
		).resolves.toBeDefined();
	});

	test("is idempotent: a second logout keeps the first revocation time", async () => {
		await kit.logOut({ refreshToken: tokens.refreshToken });
		kit.clock.advance({ minutes: 5 });

		await kit.logOut({ refreshToken: tokens.refreshToken });

		expect(sessionAt("id-3")?.revokedAt).toEqual(TEST_START);
	});

	test("does nothing for an unknown refresh token", async () => {
		await kit.logOut({ refreshToken: "not-a-real-token" });

		expect(sessionAt("id-3")?.revokedAt).toBeNull();
	});

	test("revokes the session when given a rotated-out refresh token", async () => {
		await kit.refreshSession({ refreshToken: tokens.refreshToken });

		await kit.logOut({ refreshToken: tokens.refreshToken });

		expect(sessionAt("id-3")?.revokedAt).toEqual(TEST_START);
	});
});
