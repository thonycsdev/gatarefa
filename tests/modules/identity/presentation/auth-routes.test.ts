import { beforeEach, describe, expect, test } from "bun:test";
import type { ErrorBody } from "@/shared/presentation/http/errors.ts";
import type { Router } from "@/shared/presentation/http/router.ts";
import { createIdentityTestKit, postJson } from "../identity-test-kit.ts";

const validBody = {
	name: "Ana",
	email: "ana@example.com",
	password: "12345678",
	timezone: "America/Sao_Paulo",
	acceptedTerms: true,
};

let router: Router;

beforeEach(() => {
	router = createIdentityTestKit().router;
});

const postRegister = (body: unknown) =>
	router(
		new Request("http://localhost/v1/auth/register", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: typeof body === "string" ? body : JSON.stringify(body),
		}),
	);

const errorCode = async (response: Response) =>
	((await response.json()) as ErrorBody).error.code;

describe("POST /v1/auth/register", () => {
	test("answers 201 with the user, the household and Bearer tokens in the body", async () => {
		const response = await postRegister(validBody);

		expect(response.status).toBe(201);
		expect(await response.json()).toEqual({
			user: { id: "id-2", name: "Ana", email: "ana@example.com" },
			household: { id: "id-1", name: null, timezone: "America/Sao_Paulo" },
			tokens: {
				tokenType: "Bearer",
				accessToken: expect.stringMatching(/^[\w-]+\.[\w-]+\.[\w-]+$/),
				accessTokenExpiresAt: "2026-12-10T12:15:00Z",
				refreshToken: "refresh-1",
				refreshTokenExpiresAt: "2027-01-09T12:00:00Z",
			},
		});
	});

	test("accepts an optional household name", async () => {
		const response = await postRegister({
			...validBody,
			householdName: "Casa da Ana",
		});

		expect(response.status).toBe(201);
		expect(await response.json()).toMatchObject({
			household: { name: "Casa da Ana" },
		});
	});

	test("answers 422 validation_error for a household name over 100 characters", async () => {
		const response = await postRegister({
			...validBody,
			householdName: "a".repeat(101),
		});

		expect(response.status).toBe(422);
		expect(await errorCode(response)).toBe("validation_error");
	});

	test("sets no cookie: the app sends the token as Authorization: Bearer (RNF-03)", async () => {
		const response = await postRegister(validBody);

		expect(response.headers.get("set-cookie")).toBeNull();
	});

	test("never returns the password hash", async () => {
		const response = await postRegister(validBody);

		expect(await response.text()).not.toContain("hashed:");
	});

	test("answers 409 when the email is taken", async () => {
		await postRegister(validBody);
		const response = await postRegister(validBody);

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			error: {
				code: "email_already_registered",
				message: "An account with this email already exists",
			},
		});
	});

	test("answers 400 malformed_request for malformed JSON", async () => {
		const response = await postRegister("{not json");

		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("malformed_request");
	});

	test.each([
		["missing name", { ...validBody, name: undefined }],
		["missing password", { ...validBody, password: undefined }],
		["missing timezone", { ...validBody, timezone: undefined }],
		["a password that is not a string", { ...validBody, password: 12345678 }],
	])("answers 400 malformed_request for %s", async (_, body) => {
		const response = await postRegister(body);

		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("malformed_request");
	});

	test.each([
		["blank name", { ...validBody, name: "   " }],
		["invalid email", { ...validBody, email: "not-an-email" }],
	])("answers 422 validation_error for %s", async (_, body) => {
		const response = await postRegister(body);

		expect(response.status).toBe(422);
		expect(await errorCode(response)).toBe("validation_error");
	});

	test("answers 422 password_too_short for a 7-character password", async () => {
		const response = await postRegister({ ...validBody, password: "1234567" });

		expect(response.status).toBe(422);
		expect(await errorCode(response)).toBe("password_too_short");
	});

	test("answers 422 invalid_timezone for an unknown zone", async () => {
		const response = await postRegister({
			...validBody,
			timezone: "Mars/Olympus",
		});

		expect(response.status).toBe(422);
		expect(await errorCode(response)).toBe("invalid_timezone");
	});

	test.each([
		["false", { ...validBody, acceptedTerms: false }],
		["missing", { ...validBody, acceptedTerms: undefined }],
	])(
		"answers 422 terms_not_accepted when the terms are %s (RNF-11)",
		async (_, body) => {
			const response = await postRegister(body);

			expect(response.status).toBe(422);
			expect(await errorCode(response)).toBe("terms_not_accepted");
		},
	);

	test("answers 400 malformed_request when acceptedTerms is not a boolean", async () => {
		const response = await postRegister({ ...validBody, acceptedTerms: "yes" });

		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("malformed_request");
	});

	test("never echoes the submitted password in an error", async () => {
		const response = await postRegister({ ...validBody, password: "abc" });

		expect(await response.text()).not.toContain("abc");
	});
});

describe("POST /v1/auth/login", () => {
	beforeEach(async () => {
		await router(postJson("/v1/auth/register", validBody));
	});

	test("answers 200 with the user, the household and Bearer tokens", async () => {
		const response = await router(
			postJson("/v1/auth/login", {
				email: "ana@example.com",
				password: "12345678",
			}),
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			user: { id: "id-2", name: "Ana", email: "ana@example.com" },
			household: { id: "id-1" },
			tokens: {
				tokenType: "Bearer",
				accessToken: expect.any(String),
				accessTokenExpiresAt: "2026-12-10T12:15:00Z",
				refreshToken: "refresh-2",
				refreshTokenExpiresAt: "2027-01-09T12:00:00Z",
			},
		});
	});

	test.each([
		["wrong password", { email: "ana@example.com", password: "wrong-pass" }],
		["unknown email", { email: "nobody@example.com", password: "12345678" }],
	])("answers the same 401 invalid_credentials for %s", async (_, body) => {
		const response = await router(postJson("/v1/auth/login", body));

		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({
			error: {
				code: "invalid_credentials",
				message: "Email or password is incorrect",
			},
		});
	});

	test("answers 400 malformed_request for a missing password", async () => {
		const response = await router(
			postJson("/v1/auth/login", { email: "ana@example.com" }),
		);

		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("malformed_request");
	});
});

describe("POST /v1/auth/refresh", () => {
	let refreshToken: string;

	beforeEach(async () => {
		const response = await router(postJson("/v1/auth/register", validBody));
		refreshToken = (
			(await response.json()) as { tokens: { refreshToken: string } }
		).tokens.refreshToken;
	});

	test("answers 200 with a new pair of tokens", async () => {
		const response = await router(
			postJson("/v1/auth/refresh", { refreshToken }),
		);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			tokens: {
				tokenType: "Bearer",
				accessToken: expect.any(String),
				accessTokenExpiresAt: "2026-12-10T12:15:00Z",
				refreshToken: "refresh-2",
				refreshTokenExpiresAt: "2027-01-09T12:00:00Z",
			},
		});
	});

	test("answers 401 invalid_refresh_token when the same token is used twice", async () => {
		await router(postJson("/v1/auth/refresh", { refreshToken }));
		const response = await router(
			postJson("/v1/auth/refresh", { refreshToken }),
		);

		expect(response.status).toBe(401);
		expect(await errorCode(response)).toBe("invalid_refresh_token");
	});

	test("answers 400 malformed_request without a refresh token", async () => {
		const response = await router(postJson("/v1/auth/refresh", {}));

		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("malformed_request");
	});

	test("does not accept the access token in place of the refresh token", async () => {
		const response = await router(
			postJson("/v1/auth/refresh", {
				refreshToken: "eyJhbGciOiJIUzI1NiJ9.e30.x",
			}),
		);

		expect(response.status).toBe(401);
	});
});

describe("POST /v1/auth/logout", () => {
	let refreshToken: string;

	beforeEach(async () => {
		const response = await router(postJson("/v1/auth/register", validBody));
		refreshToken = (
			(await response.json()) as { tokens: { refreshToken: string } }
		).tokens.refreshToken;
	});

	test("answers 204 with no body, without needing an access token", async () => {
		const response = await router(
			postJson("/v1/auth/logout", { refreshToken }),
		);

		expect(response.status).toBe(204);
		expect(await response.text()).toBe("");
	});

	test("the refresh token answers 401 on refresh afterwards", async () => {
		await router(postJson("/v1/auth/logout", { refreshToken }));

		const response = await router(
			postJson("/v1/auth/refresh", { refreshToken }),
		);

		expect(response.status).toBe(401);
		expect(await errorCode(response)).toBe("invalid_refresh_token");
	});

	test("answers 204 again when logging out twice", async () => {
		await router(postJson("/v1/auth/logout", { refreshToken }));

		const response = await router(
			postJson("/v1/auth/logout", { refreshToken }),
		);

		expect(response.status).toBe(204);
	});

	test("answers 204 for an unknown refresh token, revealing nothing", async () => {
		const response = await router(
			postJson("/v1/auth/logout", { refreshToken: "unknown-token" }),
		);

		expect(response.status).toBe(204);
	});

	test("answers 400 malformed_request without a refresh token", async () => {
		const response = await router(postJson("/v1/auth/logout", {}));

		expect(response.status).toBe(400);
		expect(await errorCode(response)).toBe("malformed_request");
	});
});
