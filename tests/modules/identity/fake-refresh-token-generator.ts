import type { RefreshTokenGenerator } from "@/modules/identity/application/ports/refresh-token-generator.ts";

/** Predictable tokens (`refresh-1`, `refresh-2`, ...) with a visibly different hash. */
export class FakeRefreshTokenGenerator implements RefreshTokenGenerator {
	private last = 0;

	generate(): string {
		this.last += 1;
		return `refresh-${this.last}`;
	}

	hash(token: string): string {
		return `sha256:${token}`;
	}
}
