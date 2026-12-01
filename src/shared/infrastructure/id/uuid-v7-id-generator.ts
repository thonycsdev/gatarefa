import type { IdGenerator } from "../../application/id-generator.ts";

export class UuidV7IdGenerator implements IdGenerator {
	generate(): string {
		return Bun.randomUUIDv7();
	}
}
