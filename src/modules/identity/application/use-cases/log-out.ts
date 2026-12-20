import type { Clock } from "../../../../shared/application/clock.ts";
import { revokeSession } from "../../domain/session.ts";
import type { IdentityUnitOfWork } from "../ports/identity-repositories.ts";
import type { RefreshTokenGenerator } from "../ports/refresh-token-generator.ts";

export type LogOut = (input: { refreshToken: string }) => Promise<void>;

/**
 * Signs this device out by revoking the session of the presented refresh
 * token; the user's other sessions are untouched (RF-02, RNF-03).
 *
 * Idempotent and silent: an unknown, expired or already revoked token
 * succeeds without doing anything, so the answer never reveals whether a
 * token exists. A rotated-out token also revokes its session, as reuse does
 * on refresh.
 *
 * The access tokens of the revoked session stay valid until they expire (at
 * most 15 minutes), because the guard does not look sessions up.
 */
export function logOut(dependencies: {
	refreshTokenGenerator: RefreshTokenGenerator;
	unitOfWork: IdentityUnitOfWork;
	clock: Clock;
}): LogOut {
	const { refreshTokenGenerator, unitOfWork, clock } = dependencies;

	return async ({ refreshToken }) => {
		const hash = refreshTokenGenerator.hash(refreshToken);
		await unitOfWork.run(async ({ sessions }) => {
			const session =
				(await sessions.findByRefreshTokenHash(hash)) ??
				(await sessions.findByRetiredRefreshTokenHash(hash));
			if (!session || session.revokedAt) return;
			await sessions.update(revokeSession(session, clock.now()));
		});
	};
}
