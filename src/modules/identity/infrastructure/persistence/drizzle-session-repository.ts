import { eq } from "drizzle-orm";
import type { SessionRepository } from "../../application/ports/session-repository.ts";
import type { Session } from "../../domain/session.ts";
import type { DrizzleExecutor } from "./drizzle-identity-database.ts";
import { toDate, toInstant } from "./instant-mapping.ts";
import { retiredRefreshTokens, sessions } from "./schema.ts";

type SessionRow = typeof sessions.$inferSelect;

export class DrizzleSessionRepository implements SessionRepository {
	constructor(private readonly database: DrizzleExecutor) {}

	async add(session: Session): Promise<void> {
		await this.database.insert(sessions).values(toRow(session));
	}

	async update(session: Session): Promise<void> {
		await this.database
			.update(sessions)
			.set(toRow(session))
			.where(eq(sessions.id, session.id));
	}

	/**
	 * `FOR UPDATE` serializes concurrent refreshes of one token: the second
	 * waits, then no longer matches the rotated hash and is treated as reuse.
	 */
	async findByRefreshTokenHash(hash: string): Promise<Session | null> {
		const [row] = await this.database
			.select()
			.from(sessions)
			.where(eq(sessions.refreshTokenHash, hash))
			.limit(1)
			.for("update");
		return row ? toSession(row) : null;
	}

	async findByRetiredRefreshTokenHash(hash: string): Promise<Session | null> {
		const [row] = await this.database
			.select({ session: sessions })
			.from(retiredRefreshTokens)
			.innerJoin(sessions, eq(sessions.id, retiredRefreshTokens.sessionId))
			.where(eq(retiredRefreshTokens.tokenHash, hash))
			.limit(1)
			.for("update", { of: sessions });
		return row ? toSession(row.session) : null;
	}

	async retireRefreshToken(retired: {
		hash: string;
		sessionId: string;
		retiredAt: Temporal.Instant;
	}): Promise<void> {
		await this.database.insert(retiredRefreshTokens).values({
			tokenHash: retired.hash,
			sessionId: retired.sessionId,
			retiredAt: toDate(retired.retiredAt),
		});
	}
}

function toRow(session: Session): SessionRow {
	return {
		...session,
		createdAt: toDate(session.createdAt),
		expiresAt: toDate(session.expiresAt),
		revokedAt: session.revokedAt ? toDate(session.revokedAt) : null,
	};
}

function toSession(row: SessionRow): Session {
	return {
		...row,
		createdAt: toInstant(row.createdAt),
		expiresAt: toInstant(row.expiresAt),
		revokedAt: row.revokedAt ? toInstant(row.revokedAt) : null,
	};
}
