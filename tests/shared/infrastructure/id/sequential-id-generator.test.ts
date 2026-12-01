import { describe, expect, test } from "bun:test";
import { SequentialIdGenerator } from "../../../../src/shared/infrastructure/id/sequential-id-generator.ts";

describe("SequentialIdGenerator", () => {
	test("generates predictable ids in sequence", () => {
		const idGenerator = new SequentialIdGenerator();

		expect(idGenerator.generate()).toBe("id-1");
		expect(idGenerator.generate()).toBe("id-2");
		expect(idGenerator.generate()).toBe("id-3");
	});
});
