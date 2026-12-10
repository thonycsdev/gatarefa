import type { Clock } from "../../../../shared/application/clock.ts";
import { DomainError } from "../../../../shared/domain/domain-error.ts";
import {
	isSessionActive,
	revokeSession,
	rotateSession,
} from "../../domain/session.ts";
import { type SessionTokens, signAccessToken } from "../issue-session.ts";
import type { IdentityUnitOfWork } from "../ports/identity-repositories.ts";
import type { RefreshTokenGenerator } from "../ports/refresh-token-generator.ts";
import type { TokenSigner } from "../ports/token-signer.ts";

export type RefreshSession = (input: {
	refreshToken: string;
}) => Promise<{ tokens: SessionTokens }>;

type Outcome =
	| { kind: "rotated"; tokens: SessionTokens }
	| { kind: "rejected" };

/**
 * Trades a refresh token for a new access + refresh pair (RNF-03). The
 * presented token is retired at once (rotation). Presenting a retired token
 * again means it was copied, so the whole session is revoked.
 */
export function refreshSession(dependencies: {
	refreshTokenGenerator: RefreshTokenGenerator;
	tokenSigner: TokenSigner;
	unitOfWork: IdentityUnitOfWork;
	clock: Clock;
}): RefreshSession {
	const { refreshTokenGenerator, tokenSigner, unitOfWork, clock } =
		dependencies;

	return async ({ refreshToken }) => {
		const now = clock.now();
		const presentedHash = refreshTokenGenerator.hash(refreshToken);

		// Rejections return instead of throwing, so a reuse revocation still commits.
		const outcome = await unitOfWork.run(
			async ({ sessions, households }): Promise<Outcome> => {
				const session = await sessions.findByRefreshTokenHash(presentedHash);
				if (!session) {
					const reused =
						await sessions.findByRetiredRefreshTokenHash(presentedHash);
					if (reused) await sessions.update(revokeSession(reused, now));
					return { kind: "rejected" };
				}
				if (!isSessionActive(session, now)) return { kind: "rejected" };

				const householdId = await households.findHouseholdIdOfUser(
					session.userId,
				);
				if (!householdId) return { kind: "rejected" };

				const newRefreshToken = refreshTokenGenerator.generate();
				const rotated = rotateSession(
					session,
					refreshTokenGenerator.hash(newRefreshToken),
					now,
				);
				await sessions.retireRefreshToken({
					hash: presentedHash,
					sessionId: session.id,
					retiredAt: now,
				});
				await sessions.update(rotated);

				return {
					kind: "rotated",
					tokens: {
						tokenType: "Bearer",
						...(await signAccessToken(tokenSigner, {
							userId: session.userId,
							householdId,
							sessionId: session.id,
							now,
						})),
						refreshToken: newRefreshToken,
						refreshTokenExpiresAt: rotated.expiresAt,
					},
				};
			},
		);

		if (outcome.kind === "rejected") {
			throw new DomainError(
				"invalid_refresh_token",
				"The refresh token is invalid, expired or revoked",
			);
		}
		return { tokens: outcome.tokens };
	};
}
