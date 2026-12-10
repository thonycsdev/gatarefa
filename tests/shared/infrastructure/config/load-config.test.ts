import { describe, expect, test } from "bun:test";
import {
	ConfigError,
	loadConfig,
} from "@/shared/infrastructure/config/load-config.ts";

const validEnv = {
	DATABASE_URL: "postgres://gatarefa:gatarefa@localhost:5432/gatarefa_local",
	PORT: "3000",
	JWT_SECRET: "a-secret-that-is-at-least-32-chars",
	LOG_LEVEL: "debug",
};

const errorOf = (env: Record<string, string | undefined>): ConfigError => {
	try {
		loadConfig(env);
	} catch (error) {
		if (error instanceof ConfigError) return error;
		throw error;
	}
	throw new Error("Expected loadConfig to throw a ConfigError");
};

describe("loadConfig", () => {
	test("reads a valid environment into typed configuration", () => {
		expect(loadConfig(validEnv)).toEqual({
			databaseUrl: validEnv.DATABASE_URL,
			port: 3000,
			jwtSecret: validEnv.JWT_SECRET,
			logLevel: "debug",
		});
	});

	test("defaults PORT to 3000 and LOG_LEVEL to info", () => {
		const config = loadConfig({ ...validEnv, PORT: undefined, LOG_LEVEL: "" });

		expect(config.port).toBe(3000);
		expect(config.logLevel).toBe("info");
	});

	test("names a missing required variable", () => {
		const error = errorOf({ ...validEnv, DATABASE_URL: undefined });

		expect(error.message).toContain("DATABASE_URL");
		expect(error.message).toContain("is required");
	});

	test("treats an empty value as missing", () => {
		expect(errorOf({ ...validEnv, JWT_SECRET: "" }).message).toContain(
			"JWT_SECRET: is required",
		);
	});

	test("lists every invalid variable at once", () => {
		const error = errorOf({
			DATABASE_URL: undefined,
			PORT: "abc",
			JWT_SECRET: "short",
			LOG_LEVEL: "loud",
		});

		for (const name of ["DATABASE_URL", "PORT", "JWT_SECRET", "LOG_LEVEL"]) {
			expect(error.message).toContain(name);
		}
	});

	test.each(["abc", "0", "70000", "30.5"])("rejects PORT=%s", (port) => {
		expect(errorOf({ ...validEnv, PORT: port }).message).toContain("PORT");
	});

	test("rejects a DATABASE_URL that is not a PostgreSQL URL", () => {
		const error = errorOf({
			...validEnv,
			DATABASE_URL: "mysql://localhost/gatarefa",
		});

		expect(error.message).toContain("DATABASE_URL");
	});

	test("never echoes the secret in the error message", () => {
		const error = errorOf({ ...validEnv, JWT_SECRET: "too-short-secret" });

		expect(error.message).toContain("JWT_SECRET");
		expect(error.message).not.toContain("too-short-secret");
	});
});
