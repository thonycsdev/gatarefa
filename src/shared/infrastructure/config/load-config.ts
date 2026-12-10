import { z } from "zod";

const required = { error: () => "is required" };

const environmentSchema = z.object({
	DATABASE_URL: z.url({
		protocol: /^postgres(ql)?$/,
		error: (issue) =>
			issue.input === undefined ? "is required" : "must be a postgres:// URL",
	}),
	PORT: z.coerce
		.number({ error: () => "must be a number" })
		.int("must be an integer")
		.min(1, "must be between 1 and 65535")
		.max(65535, "must be between 1 and 65535")
		.default(3000),
	JWT_SECRET: z.string(required).min(32, "must be at least 32 characters"),
	LOG_LEVEL: z
		.enum(["debug", "info", "warn", "error"], {
			error: () => "must be one of debug, info, warn, error",
		})
		.default("info"),
});

export type Config = {
	databaseUrl: string;
	port: number;
	jwtSecret: string;
	logLevel: "debug" | "info" | "warn" | "error";
};

export class ConfigError extends Error {
	override readonly name = "ConfigError";
}

/**
 * Validates the environment at startup. Empty values count as missing, and
 * every problem is reported at once, without echoing any value.
 */
export function loadConfig(env: Record<string, string | undefined>): Config {
	const present = Object.fromEntries(
		Object.entries(env).filter(([, value]) => value !== ""),
	);
	const result = environmentSchema.safeParse(present);
	if (!result.success) {
		const problems = result.error.issues.map(
			(issue) => `  - ${issue.path.join(".")}: ${issue.message}`,
		);
		throw new ConfigError(
			`Invalid environment configuration:\n${problems.join("\n")}`,
		);
	}
	const { DATABASE_URL, PORT, JWT_SECRET, LOG_LEVEL } = result.data;
	return {
		databaseUrl: DATABASE_URL,
		port: PORT,
		jwtSecret: JWT_SECRET,
		logLevel: LOG_LEVEL,
	};
}
