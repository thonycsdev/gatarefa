import type { Route } from "./router.ts";

export const helloWorldRoutes: readonly Route[] = [
	{
		method: "GET",
		path: "/hello",
		public: true,
		handler: () => Response.json({ message: "Hello, World!" }),
	},
];
