import { z } from "zod";
import { DomainError } from "../../../shared/domain/domain-error.ts";
import { errorResponse } from "../../../shared/presentation/http/errors.ts";
import type { Route } from "../../../shared/presentation/http/router.ts";
import { parseJsonBody } from "../../../shared/presentation/http/validation.ts";
import type { SessionTokens } from "../application/issue-session.ts";
import type { LogOut } from "../application/use-cases/log-out.ts";
import type { Login } from "../application/use-cases/login.ts";
import type { RefreshSession } from "../application/use-cases/refresh-session.ts";
import type { RegisterUser } from "../application/use-cases/register-user.ts";

const registerBodySchema = z.object({
	name: z.string().trim().min(1).max(100),
	email: z.email().max(254),
	password: z.string(),
	timezone: z.string().min(1),
	// Optional in the shape so a missing value is a rule violation (422), like `false`.
	acceptedTerms: z.boolean().optional(),
	householdName: z.string().trim().max(100).nullish(),
});

const loginBodySchema = z.object({
	email: z.string().min(1).max(254),
	password: z.string().min(1).max(1024),
});

const refreshBodySchema = z.object({
	refreshToken: z.string().min(1).max(512),
});

/** HTTP status for each domain error code these routes can produce. */
const STATUS_BY_ERROR_CODE: Record<string, number> = {
	email_already_registered: 409,
	password_too_short: 422,
	password_too_long: 422,
	invalid_name: 422,
	invalid_timezone: 422,
	terms_not_accepted: 422,
	invalid_credentials: 401,
	invalid_refresh_token: 401,
};

export function authRoutes(dependencies: {
	registerUser: RegisterUser;
	login: Login;
	refreshSession: RefreshSession;
	logOut: LogOut;
}): readonly Route[] {
	return [
		{
			method: "POST",
			path: "/auth/register",
			public: true,
			handler: async (request) => {
				const body = await parseJsonBody(request, registerBodySchema);
				if (!body.ok) return body.response;

				try {
					const { user, household, tokens } = await dependencies.registerUser(
						body.data,
					);
					return Response.json(
						{ user, household, tokens: serializeTokens(tokens) },
						{ status: 201 },
					);
				} catch (error) {
					return domainErrorResponse(error);
				}
			},
		},
		{
			method: "POST",
			path: "/auth/login",
			public: true,
			handler: async (request) => {
				const body = await parseJsonBody(request, loginBodySchema);
				if (!body.ok) return body.response;

				try {
					const { user, household, tokens } = await dependencies.login(
						body.data,
					);
					return Response.json({
						user,
						household,
						tokens: serializeTokens(tokens),
					});
				} catch (error) {
					return domainErrorResponse(error);
				}
			},
		},
		{
			method: "POST",
			path: "/auth/refresh",
			public: true,
			handler: async (request) => {
				const body = await parseJsonBody(request, refreshBodySchema);
				if (!body.ok) return body.response;

				try {
					const { tokens } = await dependencies.refreshSession(body.data);
					return Response.json({ tokens: serializeTokens(tokens) });
				} catch (error) {
					return domainErrorResponse(error);
				}
			},
		},
		{
			method: "POST",
			path: "/auth/logout",
			// The refresh token is the credential, so a device can sign out after its access token expired.
			public: true,
			handler: async (request) => {
				const body = await parseJsonBody(request, refreshBodySchema);
				if (!body.ok) return body.response;

				await dependencies.logOut(body.data);
				return new Response(null, { status: 204 });
			},
		},
	];
}

function serializeTokens(tokens: SessionTokens) {
	return {
		tokenType: tokens.tokenType,
		accessToken: tokens.accessToken,
		accessTokenExpiresAt: tokens.accessTokenExpiresAt.toString(),
		refreshToken: tokens.refreshToken,
		refreshTokenExpiresAt: tokens.refreshTokenExpiresAt.toString(),
	};
}

function domainErrorResponse(error: unknown): Response {
	if (!(error instanceof DomainError)) throw error;
	const status = STATUS_BY_ERROR_CODE[error.code];
	if (status === undefined) throw error;
	return errorResponse(status, error.code, error.message);
}
