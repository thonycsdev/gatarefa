import type { RefreshTokenGenerator } from "../../application/ports/refresh-token-generator.ts";

const TOKEN_BYTES = 32;

/**
 * 256 random bits, base64url encoded. Hashed with plain SHA-256: the token is
 * already unguessable, so a salt or slow hash adds nothing and would prevent
 * looking the session up by hash.
 */
export class RandomRefreshTokenGenerator implements RefreshTokenGenerator {
	generate(): string {
		const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
		return Buffer.from(bytes).toString("base64url");
	}

	hash(token: string): string {
		return new Bun.CryptoHasher("sha256").update(token).digest("hex");
	}
}
