import type { SessionRepository } from "../../application/ports/session-repository.ts";
import type { Session } from "../../domain/session.ts";

export class InMemorySessionRepository implements SessionRepository {
	readonly sessions = new Map<string, Session>();
	/** Retired refresh token hash → session id. */
	readonly retiredTokens = new Map<string, string>();

	async add(session: Session): Promise<void> {
		this.sessions.set(session.id, session);
	}

	async update(session: Session): Promise<void> {
		this.sessions.set(session.id, session);
	}

	async findByRefreshTokenHash(hash: string): Promise<Session | null> {
		for (const session of this.sessions.values()) {
			if (session.refreshTokenHash === hash) return session;
		}
		return null;
	}

	async findByRetiredRefreshTokenHash(hash: string): Promise<Session | null> {
		const sessionId = this.retiredTokens.get(hash);
		return sessionId ? (this.sessions.get(sessionId) ?? null) : null;
	}

	async retireRefreshToken(retired: {
		hash: string;
		sessionId: string;
	}): Promise<void> {
		this.retiredTokens.set(retired.hash, retired.sessionId);
	}
}
