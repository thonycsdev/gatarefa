import { describe, expect, test } from "bun:test";
import { z } from "zod";
import type { ErrorBody } from "@/shared/presentation/http/errors.ts";
import { parseJsonBody } from "@/shared/presentation/http/validation.ts";

const schema = z.strictObject({
	name: z.string().trim().min(1),
	email: z.email(),
});

const request = (body: string) =>
	new Request("http://localhost/", { method: "POST", body });

const failureOf = async (body: string) => {
	const result = await parseJsonBody(request(body), schema);
	if (result.ok) throw new Error("expected a failure");
	return {
		status: result.response.status,
		body: (await result.response.json()) as ErrorBody,
	};
};

describe("parseJsonBody (RNF-23)", () => {
	test("returns the parsed data for a valid body", async () => {
		const result = await parseJsonBody(
			request(JSON.stringify({ name: " Ana ", email: "ana@example.com" })),
			schema,
		);

		expect(result).toEqual({
			ok: true,
			data: { name: "Ana", email: "ana@example.com" },
		});
	});

	test("answers 400 malformed_request for a body that is not JSON", async () => {
		const failure = await failureOf("{not json");

		expect(failure.status).toBe(400);
		expect(failure.body.error.code).toBe("malformed_request");
	});

	test.each([
		["a missing field", { email: "ana@example.com" }],
		["a field of the wrong type", { name: 42, email: "ana@example.com" }],
		["an unexpected field", { name: "Ana", email: "a@b.com", admin: true }],
		["a body that is not an object", ["Ana"]],
	])("answers 400 malformed_request for %s", async (_, body) => {
		const failure = await failureOf(JSON.stringify(body));

		expect(failure.status).toBe(400);
		expect(failure.body.error.code).toBe("malformed_request");
	});

	test.each([
		["a blank string", { name: "   ", email: "ana@example.com" }, "name"],
		["a bad email format", { name: "Ana", email: "not-an-email" }, "email"],
	])(
		"answers 422 validation_error naming the field for %s",
		async (_, body, field) => {
			const failure = await failureOf(JSON.stringify(body));

			expect(failure.status).toBe(422);
			expect(failure.body.error.code).toBe("validation_error");
			expect(failure.body.error.message).toStartWith(`${field}:`);
		},
	);

	test("never echoes the submitted value", async () => {
		const failure = await failureOf(
			JSON.stringify({ name: "Ana", email: "secret-value" }),
		);

		expect(JSON.stringify(failure.body)).not.toContain("secret-value");
	});
});
