import {
	ConfigError,
	loadConfig,
} from "./shared/infrastructure/config/load-config.ts";
import { checkDatabaseHealth } from "./shared/infrastructure/database/check-database-health.ts";
import { createDatabase } from "./shared/infrastructure/database/database-connection.ts";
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
const router = createRouter([
	...healthRoutes({ checkDatabase: () => checkDatabaseHealth(database) }),
	...helloWorldRoutes,
]);

const server = Bun.serve({
	port: config.port,
	fetch: router,
});

console.log(`Server listening on ${server.url}`);
