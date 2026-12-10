import type { z } from "zod";
import { errorResponse } from "./errors.ts";

export type ParseResult<T> =
	| { ok: true; data: T }
	| { ok: false; response: Response };

/**
 * Reads the request body as JSON and validates it against `schema`. On failure
 * the result carries a ready `400 validation_error` response naming the first
 * invalid field, without echoing any submitted value.
 */
export async function parseJsonBody<TSchema extends z.ZodType>(
	request: Request,
	schema: TSchema,
): Promise<ParseResult<z.output<TSchema>>> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return invalid("Request body must be valid JSON");
	}

	const result = schema.safeParse(body);
	if (!result.success) {
		const issue = result.error.issues[0];
		const field = issue?.path.join(".");
		const message = field ? `${field}: ${issue?.message}` : "Invalid request";
		return invalid(message);
	}
	return { ok: true, data: result.data };
}

function invalid(message: string): { ok: false; response: Response } {
	return {
		ok: false,
		response: errorResponse(400, "validation_error", message),
	};
}
