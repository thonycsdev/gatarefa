import { expect, test } from "bun:test";
import { RandomRefreshTokenGenerator } from "@/modules/identity/infrastructure/security/random-refresh-token-generator.ts";

const generator = new RandomRefreshTokenGenerator();

test("generates 32 random bytes as base64url (43 characters, no padding)", () => {
	const token = generator.generate();

	expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
	expect(Buffer.from(token, "base64url")).toHaveLength(32);
});

test("never repeats a token", () => {
	const tokens = new Set(
		Array.from({ length: 100 }, () => generator.generate()),
	);

	expect(tokens.size).toBe(100);
});

test("hashes with SHA-256, in hex", () => {
	// Known vector: SHA-256("abc").
	expect(generator.hash("abc")).toBe(
		"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
	);
});
