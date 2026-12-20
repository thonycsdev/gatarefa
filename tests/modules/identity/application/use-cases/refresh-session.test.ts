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

const session = () => kit.unitOfWork.sessions.sessions.get("id-3");

describe("refreshSession (RNF-03)", () => {
	test("returns a new access token and a new refresh token for the same session", async () => {
		kit.clock.advance({ minutes: 20 });

		const result = await kit.refreshSession({
			refreshToken: tokens.refreshToken,
		});

		expect(result.tokens.refreshToken).toBe("refresh-2");
		expect(result.tokens.refreshToken).not.toBe(tokens.refreshToken);
		expect(
			await kit.tokenSigner.verify(result.tokens.accessToken, kit.clock.now()),
		).toMatchObject({ userId: "id-2", householdId: "id-1", sessionId: "id-3" });
		expect(result.tokens.accessTokenExpiresAt).toEqual(
			TEST_START.add({ minutes: 35 }),
		);
	});

	test("rotates: stores the new hash and restarts the 30-day window", async () => {
		kit.clock.advance({ hours: 24 * 10 });

		const result = await kit.refreshSession({
			refreshToken: tokens.refreshToken,
		});

		expect(session()?.refreshTokenHash).toBe("sha256:refresh-2");
		expect(session()?.expiresAt).toEqual(kit.clock.now().add({ hours: 720 }));
		expect(result.tokens.refreshTokenExpiresAt).toEqual(
			kit.clock.now().add({ hours: 720 }),
		);
	});

	test("the new refresh token works for the next refresh", async () => {
		const first = await kit.refreshSession({
			refreshToken: tokens.refreshToken,
		});

		const second = await kit.refreshSession({
			refreshToken: first.tokens.refreshToken,
		});

		expect(second.tokens.refreshToken).toBe("refresh-3");
	});

	test("rejects an unknown refresh token", async () => {
		await expect(
			kit.refreshSession({ refreshToken: "never-issued" }),
		).rejects.toMatchObject({ code: "invalid_refresh_token" });
	});

	test("rejects an expired session", async () => {
		kit.clock.advance({ hours: 720 });

		await expect(
			kit.refreshSession({ refreshToken: tokens.refreshToken }),
		).rejects.toMatchObject({ code: "invalid_refresh_token" });
	});

	test("rejects a revoked session", async () => {
		const current = session();
		if (!current) throw new Error("session missing");
		kit.unitOfWork.sessions.sessions.set(current.id, {
			...current,
			revokedAt: TEST_START,
		});

		await expect(
			kit.refreshSession({ refreshToken: tokens.refreshToken }),
		).rejects.toMatchObject({ code: "invalid_refresh_token" });
	});

	describe("reuse of a rotated-out token (stolen token)", () => {
		test("is rejected and revokes the session", async () => {
			await kit.refreshSession({ refreshToken: tokens.refreshToken });

			await expect(
				kit.refreshSession({ refreshToken: tokens.refreshToken }),
			).rejects.toMatchObject({ code: "invalid_refresh_token" });
			expect(session()?.revokedAt).toEqual(TEST_START);
		});

		test("also locks out whoever holds the newest token", async () => {
			const rotated = await kit.refreshSession({
				refreshToken: tokens.refreshToken,
			});
			await kit
				.refreshSession({ refreshToken: tokens.refreshToken })
				.catch(() => {});

			await expect(
				kit.refreshSession({ refreshToken: rotated.tokens.refreshToken }),
			).rejects.toMatchObject({ code: "invalid_refresh_token" });
		});

		test("leaves the user's other sessions untouched", async () => {
			const other = await kit.login({
				email: "ana@example.com",
				password: "12345678",
			});
			await kit.refreshSession({ refreshToken: tokens.refreshToken });
			await kit
				.refreshSession({ refreshToken: tokens.refreshToken })
				.catch(() => {});

			const result = await kit.refreshSession({
				refreshToken: other.tokens.refreshToken,
			});
			expect(result.tokens.refreshToken).toBeString();
		});
	});
});
