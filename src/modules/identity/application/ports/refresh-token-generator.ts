export interface RefreshTokenGenerator {
	/** A new opaque, unguessable token to hand to the client. */
	generate(): string;
	/** The deterministic hash stored and looked up in place of the token. */
	hash(token: string): string;
}
