import { describe, expect, test } from "bun:test";
import {
	createHousehold,
	isValidTimezone,
} from "@/modules/identity/domain/household.ts";

describe("isValidTimezone (RNF-16)", () => {
	test("accepts IANA zones", () => {
		expect(isValidTimezone("America/Sao_Paulo")).toBe(true);
		expect(isValidTimezone("UTC")).toBe(true);
	});

	test("rejects unknown names", () => {
		expect(isValidTimezone("Mars/Olympus")).toBe(false);
		expect(isValidTimezone("")).toBe(false);
	});

	test("rejects fixed offsets, which ignore daylight saving time", () => {
		expect(isValidTimezone("-03:00")).toBe(false);
		expect(isValidTimezone("+01:00")).toBe(false);
	});
});

describe("createHousehold", () => {
	const base = {
		id: "id-1",
		timezone: "UTC",
		createdAt: Temporal.Instant.from("2026-12-10T12:00:00Z"),
	};

	test("trims the name", () => {
		expect(createHousehold({ ...base, name: "  Nossa casa " }).name).toBe(
			"Nossa casa",
		);
	});

	test.each([
		["missing", undefined],
		["null", null],
		["blank", "   "],
	])("has no name when the name is %s", (_, name) => {
		expect(createHousehold({ ...base, name }).name).toBeNull();
	});

	test("throws invalid_timezone for an unknown zone", () => {
		expect(() =>
			createHousehold({
				id: "id-1",
				timezone: "Nowhere/City",
				createdAt: Temporal.Instant.from("2026-12-10T12:00:00Z"),
			}),
		).toThrow(expect.objectContaining({ code: "invalid_timezone" }));
	});
});
