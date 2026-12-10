import {
	ConfigError,
	loadConfig,
} from "./shared/infrastructure/config/load-config.ts";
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
const router = createRouter([...helloWorldRoutes]);

const server = Bun.serve({
	port: config.port,
	fetch: router,
});

console.log(`Server listening on ${server.url}`);
