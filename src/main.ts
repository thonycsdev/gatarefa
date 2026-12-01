import { helloWorldRoutes } from "./shared/presentation/http/hello-world-routes.ts";
import { createRouter } from "./shared/presentation/http/router.ts";

const router = createRouter([...helloWorldRoutes]);

const server = Bun.serve({
	port: Number(Bun.env.PORT ?? 3000),
	fetch: router,
});

console.log(`Server listening on ${server.url}`);
