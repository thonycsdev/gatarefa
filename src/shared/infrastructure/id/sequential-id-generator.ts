import type { IdGenerator } from "../../application/id-generator.ts";

export class SequentialIdGenerator implements IdGenerator {
	private lastId = 0;

	generate(): string {
		this.lastId += 1;
		return `id-${this.lastId}`;
	}
}
