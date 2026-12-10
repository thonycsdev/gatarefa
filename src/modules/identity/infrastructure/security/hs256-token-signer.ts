import type {
	AccessTokenClaims,
	TokenSigner,
} from "../../application/ports/token-signer.ts";

const HEADER = { alg: "HS256", typ: "JWT" } as const;

type Payload = {
	sub: string;
	hid: string;
	sid: string;
	iat: number;
	exp: number;
};

/** JWT signed with HMAC-SHA256 through Web Crypto; `verify` checks the signature in constant time. */
export class Hs256TokenSigner implements TokenSigner {
	private readonly key: Promise<CryptoKey>;

	constructor(secret: string) {
		this.key = crypto.subtle.importKey(
			"raw",
			new TextEncoder().encode(secret),
			{ name: "HMAC", hash: "SHA-256" },
			false,
			["sign", "verify"],
		);
	}

	async sign(claims: AccessTokenClaims): Promise<string> {
		const payload: Payload = {
			sub: claims.userId,
			hid: claims.householdId,
			sid: claims.sessionId,
			iat: toSeconds(claims.issuedAt),
			exp: toSeconds(claims.expiresAt),
		};
		const signingInput = `${encodeJson(HEADER)}.${encodeJson(payload)}`;
		const signature = await crypto.subtle.sign(
			"HMAC",
			await this.key,
			new TextEncoder().encode(signingInput),
		);
		return `${signingInput}.${Buffer.from(signature).toString("base64url")}`;
	}

	async verify(
		token: string,
		now: Temporal.Instant,
	): Promise<AccessTokenClaims | null> {
		const parts = token.split(".");
		if (parts.length !== 3) return null;
		const [header, payload, signature] = parts as [string, string, string];

		const validSignature = await crypto.subtle.verify(
			"HMAC",
			await this.key,
			Buffer.from(signature, "base64url"),
			new TextEncoder().encode(`${header}.${payload}`),
		);
		if (!validSignature) return null;

		const decodedHeader = decodeJson(header);
		if (decodedHeader?.alg !== HEADER.alg) return null;

		const claims = parsePayload(decodeJson(payload));
		if (!claims || claims.exp <= toSeconds(now)) return null;

		return {
			userId: claims.sub,
			householdId: claims.hid,
			sessionId: claims.sid,
			issuedAt: Temporal.Instant.fromEpochMilliseconds(claims.iat * 1000),
			expiresAt: Temporal.Instant.fromEpochMilliseconds(claims.exp * 1000),
		};
	}
}

function toSeconds(instant: Temporal.Instant): number {
	return Math.floor(instant.epochMilliseconds / 1000);
}

function encodeJson(value: unknown): string {
	return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function decodeJson(segment: string): Record<string, unknown> | null {
	try {
		const value: unknown = JSON.parse(
			Buffer.from(segment, "base64url").toString("utf8"),
		);
		return typeof value === "object" && value !== null
			? (value as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

function parsePayload(value: Record<string, unknown> | null): Payload | null {
	if (!value) return null;
	const { sub, hid, sid, iat, exp } = value;
	if (
		typeof sub !== "string" ||
		typeof hid !== "string" ||
		typeof sid !== "string" ||
		!Number.isInteger(iat) ||
		!Number.isInteger(exp)
	) {
		return null;
	}
	return { sub, hid, sid, iat: iat as number, exp: exp as number };
}
