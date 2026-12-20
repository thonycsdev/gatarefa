import { getCurrentUser } from "./modules/identity/application/use-cases/get-current-user.ts";
import { logOut } from "./modules/identity/application/use-cases/log-out.ts";
import { login } from "./modules/identity/application/use-cases/login.ts";
import { refreshSession } from "./modules/identity/application/use-cases/refresh-session.ts";
import { registerUser } from "./modules/identity/application/use-cases/register-user.ts";
import { DrizzleHouseholdRepository } from "./modules/identity/infrastructure/persistence/drizzle-household-repository.ts";
import { DrizzleIdentityUnitOfWork } from "./modules/identity/infrastructure/persistence/drizzle-identity-unit-of-work.ts";
import { DrizzleUserRepository } from "./modules/identity/infrastructure/persistence/drizzle-user-repository.ts";
import { BunPasswordHasher } from "./modules/identity/infrastructure/security/bun-password-hasher.ts";
import { Hs256TokenSigner } from "./modules/identity/infrastructure/security/hs256-token-signer.ts";
import { RandomRefreshTokenGenerator } from "./modules/identity/infrastructure/security/random-refresh-token-generator.ts";
import { authRoutes } from "./modules/identity/presentation/auth-routes.ts";
import { bearerAuthenticator } from "./modules/identity/presentation/authentication-guard.ts";
import { meRoutes } from "./modules/identity/presentation/me-routes.ts";
import { SystemClock } from "./shared/infrastructure/clock/system-clock.ts";
import {
	ConfigError,
	loadConfig,
} from "./shared/infrastructure/config/load-config.ts";
import { checkDatabaseHealth } from "./shared/infrastructure/database/check-database-health.ts";
import { createDatabase } from "./shared/infrastructure/database/database-connection.ts";
import { UuidV7IdGenerator } from "./shared/infrastructure/id/uuid-v7-id-generator.ts";
import { healthRoutes } from "./shared/presentation/http/health.ts";
import { helloWorldRoutes } from "./shared/presentation/http/hello-world-routes.ts";
import { createRouter } from "./shared/presentation/http/router.ts";

function loadConfigOrExit() {
	try {
		return loadConfig(Bun.env);
	} catch (error) {
		if (!(error instanceof ConfigError)) throw error;
		console.error(error.message);
		process.exit(1);
	}
}

const config = loadConfigOrExit();
const database = createDatabase(config.databaseUrl);
const clock = new SystemClock();
const idGenerator = new UuidV7IdGenerator();
const identityUnitOfWork = new DrizzleIdentityUnitOfWork(database);
const tokenSigner = new Hs256TokenSigner(config.jwtSecret);
const passwordHasher = new BunPasswordHasher();
const refreshTokenGenerator = new RandomRefreshTokenGenerator();

const router = createRouter(
	[
		...healthRoutes({ checkDatabase: () => checkDatabaseHealth(database) }),
		...helloWorldRoutes,
		...authRoutes({
			registerUser: registerUser({
				passwordHasher,
				refreshTokenGenerator,
				tokenSigner,
				unitOfWork: identityUnitOfWork,
				clock,
				idGenerator,
			}),
			login: login({
				passwordHasher,
				refreshTokenGenerator,
				tokenSigner,
				unitOfWork: identityUnitOfWork,
				clock,
				idGenerator,
			}),
			refreshSession: refreshSession({
				refreshTokenGenerator,
				tokenSigner,
				unitOfWork: identityUnitOfWork,
				clock,
			}),
			logOut: logOut({
				refreshTokenGenerator,
				unitOfWork: identityUnitOfWork,
				clock,
			}),
		}),
		...meRoutes({
			getCurrentUser: getCurrentUser({
				users: new DrizzleUserRepository(database),
				households: new DrizzleHouseholdRepository(database),
			}),
		}),
	],
	{ authenticate: bearerAuthenticator({ tokenSigner, clock }) },
);

const server = Bun.serve({
	port: config.port,
	fetch: router,
});

console.log(`Server listening on ${server.url}`);
