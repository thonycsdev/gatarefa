import type { IdGenerator } from "../../../shared/application/id-generator.ts";
import { createSession } from "../domain/session.ts";
import type { RefreshTokenGenerator } from "./ports/refresh-token-generator.ts";
import type { SessionRepository } from "./ports/session-repository.ts";
import type { TokenSigner } from "./ports/token-signer.ts";

export const ACCESS_TOKEN_TTL = Temporal.Duration.from({ minutes: 15 });

export type SessionTokens = {
	tokenType: "Bearer";
	accessToken: string;
	accessTokenExpiresAt: Temporal.Instant;
	refreshToken: string;
	refreshTokenExpiresAt: Temporal.Instant;
};

export type IssueSessionDependencies = {
	refreshTokenGenerator: RefreshTokenGenerator;
	tokenSigner: TokenSigner;
	idGenerator: IdGenerator;
};

/**
 * Opens a session for a signed-in device: stores the hash of a new refresh
 * token and signs a short-lived access token (RNF-03). Call it inside the
 * unit of work that must commit together with the session.
 */
export async function issueSession(
	dependencies: IssueSessionDependencies,
	sessions: SessionRepository,
	input: { userId: string; householdId: string; now: Temporal.Instant },
): Promise<SessionTokens> {
	const { refreshTokenGenerator, tokenSigner, idGenerator } = dependencies;
	const refreshToken = refreshTokenGenerator.generate();
	const session = createSession({
		id: idGenerator.generate(),
		userId: input.userId,
		refreshTokenHash: refreshTokenGenerator.hash(refreshToken),
		now: input.now,
	});
	await sessions.add(session);

	return {
		tokenType: "Bearer",
		...(await signAccessToken(tokenSigner, {
			userId: input.userId,
			householdId: input.householdId,
			sessionId: session.id,
			now: input.now,
		})),
		refreshToken,
		refreshTokenExpiresAt: session.expiresAt,
	};
}

/** Signs a 15-minute access token for an existing session. */
export async function signAccessToken(
	tokenSigner: TokenSigner,
	input: {
		userId: string;
		householdId: string;
		sessionId: string;
		now: Temporal.Instant;
	},
): Promise<{ accessToken: string; accessTokenExpiresAt: Temporal.Instant }> {
	// JWT times are whole seconds; truncating here keeps the reported expiry equal to `exp`.
	const issuedAt = input.now.round({
		smallestUnit: "second",
		roundingMode: "floor",
	});
	const accessTokenExpiresAt = issuedAt.add(ACCESS_TOKEN_TTL);
	const accessToken = await tokenSigner.sign({
		userId: input.userId,
		householdId: input.householdId,
		sessionId: input.sessionId,
		issuedAt,
		expiresAt: accessTokenExpiresAt,
	});
	return { accessToken, accessTokenExpiresAt };
}
