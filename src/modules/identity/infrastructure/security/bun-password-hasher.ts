import type { PasswordHasher } from "../../application/ports/password-hasher.ts";

/** Work factor 2^12: about a quarter of a second per hash on current hardware. */
const BCRYPT_COST = 12;

/** bcrypt through Bun's native implementation (RNF-02). */
export class BunPasswordHasher implements PasswordHasher {
	hash(plainPassword: string): Promise<string> {
		return Bun.password.hash(plainPassword, {
			algorithm: "bcrypt",
			cost: BCRYPT_COST,
		});
	}

	verify(plainPassword: string, passwordHash: string): Promise<boolean> {
		return Bun.password.verify(plainPassword, passwordHash, "bcrypt");
	}
}
