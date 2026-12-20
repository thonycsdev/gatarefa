import { getCurrentUser } from "@/modules/identity/application/use-cases/get-current-user.ts";
import { logOut } from "@/modules/identity/application/use-cases/log-out.ts";
import { login } from "@/modules/identity/application/use-cases/login.ts";
import { refreshSession } from "@/modules/identity/application/use-cases/refresh-session.ts";
import { registerUser } from "@/modules/identity/application/use-cases/register-user.ts";
import { InMemoryIdentityUnitOfWork } from "@/modules/identity/infrastructure/persistence/in-memory-identity-unit-of-work.ts";
import { Hs256TokenSigner } from "@/modules/identity/infrastructure/security/hs256-token-signer.ts";
import { authRoutes } from "@/modules/identity/presentation/auth-routes.ts";
import { bearerAuthenticator } from "@/modules/identity/presentation/authentication-guard.ts";
import { meRoutes } from "@/modules/identity/presentation/me-routes.ts";
import type { Clock } from "@/shared/application/clock.ts";
import { SequentialIdGenerator } from "@/shared/infrastructure/id/sequential-id-generator.ts";
import { createRouter } from "@/shared/presentation/http/router.ts";
import { FakePasswordHasher } from "./fake-password-hasher.ts";
import { FakeRefreshTokenGenerator } from "./fake-refresh-token-generator.ts";

export const TEST_START = Temporal.Instant.from("2026-12-10T12:00:00Z");

/** A clock tests move forward, to age tokens and sessions. */
export class AdvancingClock implements Clock {
	private current: Temporal.Instant;

	constructor(start: Temporal.Instant = TEST_START) {
		this.current = start;
	}

	now(): Temporal.Instant {
		return this.current;
	}

	advance(duration: Temporal.DurationLike): void {
		this.current = this.current.add(duration);
	}
}

/** The identity module wired on in-memory adapters, sharing one clock and one store. */
export function createIdentityTestKit() {
	const clock = new AdvancingClock();
	const unitOfWork = new InMemoryIdentityUnitOfWork();
	const tokenSigner = new Hs256TokenSigner(
		"a-test-secret-that-is-at-least-32-chars",
	);
	const shared = {
		passwordHasher: new FakePasswordHasher(),
		refreshTokenGenerator: new FakeRefreshTokenGenerator(),
		tokenSigner,
		unitOfWork,
		clock,
		idGenerator: new SequentialIdGenerator(),
	};
	const useCases = {
		registerUser: registerUser(shared),
		login: login(shared),
		refreshSession: refreshSession(shared),
		logOut: logOut(shared),
		getCurrentUser: getCurrentUser({
			users: unitOfWork.users,
			households: unitOfWork.households,
		}),
	};
	const router = createRouter(
		[...authRoutes(useCases), ...meRoutes(useCases)],
		{ authenticate: bearerAuthenticator({ tokenSigner, clock }) },
	);
	return { ...shared, ...useCases, router };
}

export const postJson = (path: string, body: unknown) =>
	new Request(`http://localhost${path}`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: typeof body === "string" ? body : JSON.stringify(body),
	});
