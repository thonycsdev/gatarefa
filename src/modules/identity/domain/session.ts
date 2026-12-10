/**
 * One signed-in device (RNF-03). The refresh token itself is never stored,
 * only its hash, so a database leak does not hand out live sessions.
 */
export type Session = {
	readonly id: string;
	readonly userId: string;
	readonly refreshTokenHash: string;
	readonly createdAt: Temporal.Instant;
	readonly expiresAt: Temporal.Instant;
	readonly revokedAt: Temporal.Instant | null;
};

/** Expressed in hours: an `Instant` has no calendar, so "30 days" is 720 hours of UTC time. */
export const REFRESH_TOKEN_TTL = Temporal.Duration.from({ hours: 30 * 24 });

export function createSession(input: {
	id: string;
	userId: string;
	refreshTokenHash: string;
	now: Temporal.Instant;
}): Session {
	return {
		id: input.id,
		userId: input.userId,
		refreshTokenHash: input.refreshTokenHash,
		createdAt: input.now,
		expiresAt: input.now.add(REFRESH_TOKEN_TTL),
		revokedAt: null,
	};
}

/** Usable to refresh: not revoked and not expired at `now`. */
export function isSessionActive(
	session: Session,
	now: Temporal.Instant,
): boolean {
	return (
		session.revokedAt === null &&
		Temporal.Instant.compare(now, session.expiresAt) < 0
	);
}

/**
 * Swaps in a new refresh token (rotation, RNF-03). The 30-day window restarts,
 * so a device used at least once a month stays signed in (RF-02).
 */
export function rotateSession(
	session: Session,
	refreshTokenHash: string,
	now: Temporal.Instant,
): Session {
	return {
		...session,
		refreshTokenHash,
		expiresAt: now.add(REFRESH_TOKEN_TTL),
	};
}

export function revokeSession(
	session: Session,
	now: Temporal.Instant,
): Session {
	return session.revokedAt ? session : { ...session, revokedAt: now };
}
