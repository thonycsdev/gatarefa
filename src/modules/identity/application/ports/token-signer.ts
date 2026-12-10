export type AccessTokenClaims = {
	userId: string;
	householdId: string;
	sessionId: string;
	issuedAt: Temporal.Instant;
	expiresAt: Temporal.Instant;
};

export interface TokenSigner {
	sign(claims: AccessTokenClaims): Promise<string>;
	/** The claims of a well-formed, correctly signed token not yet expired at `now`; otherwise null. */
	verify(
		token: string,
		now: Temporal.Instant,
	): Promise<AccessTokenClaims | null>;
}
