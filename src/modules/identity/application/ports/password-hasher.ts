export interface PasswordHasher {
	hash(plainPassword: string): Promise<string>;
	/** Compares a plain password with a stored hash; the salt is read from the hash itself. */
	verify(plainPassword: string, passwordHash: string): Promise<boolean>;
}
