import { describe, expect, test } from "bun:test";
import { Hs256TokenSigner } from "@/modules/identity/infrastructure/security/hs256-token-signer.ts";
import { bearerAuthenticator } from "@/modules/identity/presentation/authentication-guard.ts";
import { FixedClock } from "@/shared/infrastructure/clock/fixed-clock.ts";

const now = Temporal.Instant.from("2026-12-10T12:00:00Z");
const tokenSigner = new Hs256TokenSigner(
	"a-test-secret-that-is-at-least-32-chars",
);
const authenticate = bearerAuthenticator({
	tokenSigner,
	clock: new FixedClock(now),
});
const principal = { userId: "u-1", householdId: "h-1", sessionId: "s-1" };

const signToken = (expiresAt = now.add({ minutes: 15 })) =>
	tokenSigner.sign({ ...principal, issuedAt: now, expiresAt });

const withAuthorization = (authorization?: string) =>
	new Request("http://localhost/v1/me", {
		headers: authorization === undefined ? {} : { authorization },
	});

describe("bearerAuthenticator (RNF-03)", () => {
	test("returns the principal of a valid access token", async () => {
		const token = await signToken();

		expect(await authenticate(withAuthorization(`Bearer ${token}`))).toEqual(
			principal,
		);
	});

	test("accepts the scheme in any case", async () => {
		const token = await signToken();

		expect(await authenticate(withAuthorization(`bearer ${token}`))).toEqual(
			principal,
		);
	});

	test("rejects an expired access token", async () => {
		const token = await signToken(now);

		expect(await authenticate(withAuthorization(`Bearer ${token}`))).toBeNull();
	});

	test("rejects a token signed with another secret", async () => {
		const token = await new Hs256TokenSigner(
			"another-secret-that-is-32-chars-long!!",
		).sign({
			...principal,
			issuedAt: now,
			expiresAt: now.add({ minutes: 15 }),
		});

		expect(await authenticate(withAuthorization(`Bearer ${token}`))).toBeNull();
	});

	test.each([
		["no header", undefined],
		["empty header", ""],
		["another scheme", "Basic dXNlcjpwYXNz"],
		["scheme without token", "Bearer "],
		["garbage token", "Bearer not-a-jwt"],
	])("rejects %s", async (_, authorization) => {
		expect(await authenticate(withAuthorization(authorization))).toBeNull();
	});

	test("rejects the refresh token used as an access token", async () => {
		expect(
			await authenticate(
				withAuthorization("Bearer XpSc6l1k1iZkogU6YxReBiOmGm9SWzgMDxVCNxJKhBg"),
			),
		).toBeNull();
	});
});
