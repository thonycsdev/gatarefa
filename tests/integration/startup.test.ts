import { expect, test } from "bun:test";

test("the API refuses to start with a missing variable, naming it", async () => {
	const child = Bun.spawn(["bun", "--no-env-file", "src/main.ts"], {
		env: {
			PATH: Bun.env.PATH ?? "",
			JWT_SECRET: "a-secret-that-is-at-least-32-chars",
		},
		stdout: "pipe",
		stderr: "pipe",
	});

	const exitCode = await child.exited;
	const stderr = await new Response(child.stderr).text();

	expect(exitCode).toBe(1);
	expect(stderr).toContain("DATABASE_URL");
});
