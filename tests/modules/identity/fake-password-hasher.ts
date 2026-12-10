import type { PasswordHasher } from "@/modules/identity/application/ports/password-hasher.ts";

/** Reversible stand-in for bcrypt, so use case tests stay fast. */
export class FakePasswordHasher implements PasswordHasher {
	async hash(plainPassword: string): Promise<string> {
		return `hashed:${plainPassword}`;
	}

	async verify(plainPassword: string, passwordHash: string): Promise<boolean> {
		return passwordHash === `hashed:${plainPassword}`;
	}
}
