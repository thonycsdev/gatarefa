import { describe, expect, test } from "bun:test";
import { DomainError } from "../../../src/shared/domain/domain-error.ts";

describe("DomainError", () => {
	test("carries a stable code and a readable message", () => {
		const error = new DomainError(
			"invite_expired",
			"The invite code has expired",
		);

		expect(error.code).toBe("invite_expired");
		expect(error.message).toBe("The invite code has expired");
	});

	test("can be caught as an Error and identified as a DomainError", () => {
		const error: unknown = new DomainError(
			"household_full",
			"Household is full",
		);

		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(DomainError);
		expect((error as Error).name).toBe("DomainError");
	});
});
