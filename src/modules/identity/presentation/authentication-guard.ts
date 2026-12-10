import type { Clock } from "../../../shared/application/clock.ts";
import type { Authenticator } from "../../../shared/presentation/http/router.ts";
import type { TokenSigner } from "../application/ports/token-signer.ts";

const BEARER = /^Bearer[ ]+([A-Za-z0-9._~+/-]+=*)$/i;

/**
 * Reads `Authorization: Bearer <access token>` (RNF-03) and verifies the JWT.
 * Stateless: no database lookup, so a revoked session stays usable until its
 * access token expires (at most 15 minutes).
 */
export function bearerAuthenticator(dependencies: {
	tokenSigner: TokenSigner;
	clock: Clock;
}): Authenticator {
	return async (request) => {
		const match = BEARER.exec(request.headers.get("authorization") ?? "");
		const token = match?.[1];
		if (!token) return null;

		const claims = await dependencies.tokenSigner.verify(
			token,
			dependencies.clock.now(),
		);
		if (!claims) return null;
		return {
			userId: claims.userId,
			householdId: claims.householdId,
			sessionId: claims.sessionId,
		};
	};
}
