import { describe, expect, test } from "bun:test";
import {
	assertTermsAccepted,
	assertValidPassword,
	createUser,
	normalizeEmail,
} from "@/modules/identity/domain/user.ts";

const createdAt = Temporal.Instant.from("2026-12-10T12:00:00Z");

describe("normalizeEmail", () => {
	test("trims and lowercases", () => {
		expect(normalizeEmail("  Ana@Example.COM ")).toBe("ana@example.com");
	});
});

describe("assertValidPassword (RF-01)", () => {
	test("rejects 7 characters", () => {
		expect(() => assertValidPassword("1234567")).toThrow(
			expect.objectContaining({ code: "password_too_short" }),
		);
	});

	test("accepts 8 characters", () => {
		expect(() => assertValidPassword("12345678")).not.toThrow();
	});

	test("accepts exactly 72 bytes", () => {
		expect(() => assertValidPassword("a".repeat(72))).not.toThrow();
	});

	test("rejects more than 72 bytes, counting multi-byte characters", () => {
		// "ç" is 2 bytes in UTF-8: 37 of them are 74 bytes in 37 characters.
		expect(() => assertValidPassword("ç".repeat(37))).toThrow(
			expect.objectContaining({ code: "password_too_long" }),
		);
	});
});

describe("assertTermsAccepted (RNF-11)", () => {
	test.each([
		["false", false],
		["missing", undefined],
	])("rejects terms %s", (_, accepted) => {
		expect(() => assertTermsAccepted(accepted)).toThrow(
			expect.objectContaining({ code: "terms_not_accepted" }),
		);
	});

	test("accepts true", () => {
		expect(() => assertTermsAccepted(true)).not.toThrow();
	});
});

describe("createUser", () => {
	const base = {
		id: "id-1",
		email: "a@b.com",
		passwordHash: "h",
		termsAcceptedAt: createdAt,
		createdAt,
	};

	test("trims the name and normalizes the email", () => {
		const user = createUser({ ...base, name: "  Ana ", email: " A@B.com" });

		expect(user.name).toBe("Ana");
		expect(user.email).toBe("a@b.com");
	});

	test("rejects a blank name", () => {
		expect(() => createUser({ ...base, name: "   " })).toThrow(
			expect.objectContaining({ code: "invalid_name" }),
		);
	});
});
