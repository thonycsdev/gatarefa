import { describe, expect, test } from "bun:test";
import { FixedClock } from "../../../../src/shared/infrastructure/clock/fixed-clock.ts";

describe("FixedClock", () => {
	test("always returns the instant it was created with", () => {
		const clock = new FixedClock(Temporal.Instant.from("2026-11-04T22:00:00Z"));

		expect(clock.now().toString()).toBe("2026-11-04T22:00:00Z");
		expect(clock.now().toString()).toBe("2026-11-04T22:00:00Z");
	});
});
