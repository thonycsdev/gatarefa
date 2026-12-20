import { beforeEach, describe, expect, test } from "bun:test";
import type { InMemoryIdentityUnitOfWork } from "@/modules/identity/infrastructure/persistence/in-memory-identity-unit-of-work.ts";
import type { Router } from "@/shared/presentation/http/router.ts";
import {
	type AdvancingClock,
	createIdentityTestKit,
	postJson,
} from "../identity-test-kit.ts";

let unitOfWork: InMemoryIdentityUnitOfWork;
let clock: AdvancingClock;
let router: Router;

beforeEach(() => {
	({ unitOfWork, clock, router } = createIdentityTestKit());
});

const registerAna = async () => {
	const response = await router(
		new Request("http://localhost/v1/auth/register", {
			method: "POST",
			body: JSON.stringify({
				name: "Ana",
				email: "ana@example.com",
				password: "12345678",
				timezone: "America/Sao_Paulo",
				acceptedTerms: true,
				householdName: "Casa da Ana",
			}),
		}),
	);
	const body = (await response.json()) as {
		tokens: { accessToken: string; refreshToken: string };
	};
	return body.tokens;
};

const getMe = (authorization?: string) =>
	router(
		new Request("http://localhost/v1/me", {
			headers: authorization ? { authorization } : {},
		}),
	);

describe("GET /v1/me", () => {
	test("answers 200 with the profile and household for the access token returned at registration", async () => {
		const { accessToken } = await registerAna();

		const response = await getMe(`Bearer ${accessToken}`);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			user: { id: "id-2", name: "Ana", email: "ana@example.com" },
			household: {
				id: "id-1",
				name: "Casa da Ana",
				timezone: "America/Sao_Paulo",
				role: "owner",
			},
		});
	});

	test("answers 401 household_membership_not_found when the user left the household", async () => {
		const { accessToken } = await registerAna();
		unitOfWork.households.members.splice(0);

		const response = await getMe(`Bearer ${accessToken}`);

		expect(response.status).toBe(401);
		expect(await response.json()).toMatchObject({
			error: { code: "household_membership_not_found" },
		});
	});

	test("answers 401 without a Bearer token", async () => {
		const response = await getMe();

		expect(response.status).toBe(401);
		expect(response.headers.get("www-authenticate")).toStartWith("Bearer");
	});

	test("answers 401 for the refresh token: only access tokens authenticate requests", async () => {
		const { refreshToken } = await registerAna();

		expect((await getMe(`Bearer ${refreshToken}`)).status).toBe(401);
	});

	test("answers 401 once the access token is 15 minutes old", async () => {
		const { accessToken } = await registerAna();
		clock.advance({ minutes: 15 });

		expect((await getMe(`Bearer ${accessToken}`)).status).toBe(401);
	});

	test("answers 401 account_not_found when the account was deleted", async () => {
		const { accessToken } = await registerAna();
		unitOfWork.users.users.clear();

		const response = await getMe(`Bearer ${accessToken}`);

		expect(response.status).toBe(401);
		expect(await response.json()).toMatchObject({
			error: { code: "account_not_found" },
		});
	});
});

test("a refreshed access token authenticates after the first one expired", async () => {
	const { refreshToken } = await registerAna();
	clock.advance({ minutes: 16 });

	const refreshed = await router(
		postJson("/v1/auth/refresh", { refreshToken }),
	);
	const { tokens } = (await refreshed.json()) as {
		tokens: { accessToken: string };
	};

	expect((await getMe(`Bearer ${tokens.accessToken}`)).status).toBe(200);
});
