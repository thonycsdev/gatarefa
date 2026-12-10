import type { Session } from "../../domain/session.ts";

export interface SessionRepository {
	add(session: Session): Promise<void>;
	update(session: Session): Promise<void>;
	/** The session whose current refresh token has this hash, locked until the unit of work ends. */
	findByRefreshTokenHash(hash: string): Promise<Session | null>;
	/** The session that once issued this refresh token and has since rotated it, locked like above. */
	findByRetiredRefreshTokenHash(hash: string): Promise<Session | null>;
	/** Remembers a rotated-out refresh token, so presenting it again reveals a stolen token. */
	retireRefreshToken(retired: {
		hash: string;
		sessionId: string;
		retiredAt: Temporal.Instant;
	}): Promise<void>;
}
