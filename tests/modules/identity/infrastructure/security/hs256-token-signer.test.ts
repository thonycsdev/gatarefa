import { describe, expect, test } from "bun:test";
import type { AccessTokenClaims } from "@/modules/identity/application/ports/token-signer.ts";
import { Hs256TokenSigner } from "@/modules/identity/infrastructure/security/hs256-token-signer.ts";

const secret = "a-test-secret-that-is-at-least-32-chars";
const signer = new Hs256TokenSigner(secret);
const issuedAt = Temporal.Instant.from("2026-12-10T12:00:00Z");
const claims: AccessTokenClaims = {
	userId: "user-1",
	householdId: "household-1",
	sessionId: "session-1",
	issuedAt,
	expiresAt: issuedAt.add({ minutes: 15 }),
};
const beforeExpiry = issuedAt.add({ minutes: 14 });

const decodeSegment = (segment: string | undefined) =>
	JSON.parse(Buffer.from(segment ?? "", "base64url").toString("utf8"));
const encodeSegment = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString("base64url");

describe("Hs256TokenSigner", () => {
	test("signs a JWT with the documented header and claims", async () => {
		const [header, payload] = (await signer.sign(claims)).split(".");

		expect(decodeSegment(header)).toEqual({ alg: "HS256", typ: "JWT" });
		expect(decodeSegment(payload)).toEqual({
			sub: "user-1",
			hid: "household-1",
			sid: "session-1",
			iat: issuedAt.epochMilliseconds / 1000,
			exp: issuedAt.epochMilliseconds / 1000 + 900,
		});
	});

	test("produces a signature any HS256 implementation accepts", async () => {
		const [header, payload, signature] = (await signer.sign(claims)).split(".");
		const expected = new Bun.CryptoHasher("sha256", secret)
			.update(`${header}.${payload}`)
			.digest("base64url");

		expect(signature).toBe(expected);
	});

	test("verifies its own token back to the same claims", async () => {
		const token = await signer.sign(claims);

		expect(await signer.verify(token, beforeExpiry)).toEqual(claims);
	});

	test("rejects an expired token", async () => {
		const token = await signer.sign(claims);

		expect(await signer.verify(token, claims.expiresAt)).toBeNull();
	});

	test("rejects a token signed with another secret", async () => {
		const other = new Hs256TokenSigner(
			"another-secret-that-is-32-chars-long!!",
		);
		const token = await other.sign(claims);

		expect(await signer.verify(token, beforeExpiry)).toBeNull();
	});

	test("rejects a tampered payload", async () => {
		const [header, payload, signature] = (await signer.sign(claims)).split(".");
		const forged = encodeSegment({ ...decodeSegment(payload), hid: "other" });

		expect(
			await signer.verify(`${header}.${forged}.${signature}`, beforeExpiry),
		).toBeNull();
	});

	test("rejects an unsigned alg:none token", async () => {
		const [, payload] = (await signer.sign(claims)).split(".");
		const header = encodeSegment({ alg: "none", typ: "JWT" });

		expect(
			await signer.verify(`${header}.${payload}.`, beforeExpiry),
		).toBeNull();
	});

	test.each(["", "abc", "a.b", "a.b.c.d", "!!.@@.##"])(
		"rejects the malformed token %p",
		async (token) => {
			expect(await signer.verify(token, beforeExpiry)).toBeNull();
		},
	);
});
