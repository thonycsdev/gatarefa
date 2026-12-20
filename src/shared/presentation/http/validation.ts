import type { z } from "zod";
import { errorResponse } from "./errors.ts";

export type ParseResult<T> =
	| { ok: true; data: T }
	| { ok: false; response: Response };

/**
 * Issue codes meaning the body does not have the expected shape: a field is
 * missing, has the wrong type or is not expected at all.
 */
const MALFORMED_ISSUE_CODES: ReadonlySet<string> = new Set([
	"invalid_type",
	"unrecognized_keys",
	"invalid_union",
]);

/**
 * Reads the request body as JSON and validates it against `schema`, naming the
 * first invalid field without echoing any submitted value (RNF-23):
 * - `400 malformed_request` when the body is not JSON or does not have the
 *   expected shape (missing field, wrong type);
 * - `422 validation_error` when a well-formed value breaks a rule (too short,
 *   bad email format).
 */
export async function parseJsonBody<TSchema extends z.ZodType>(
	request: Request,
	schema: TSchema,
): Promise<ParseResult<z.output<TSchema>>> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return failure(400, "malformed_request", "Request body must be valid JSON");
	}

	const result = schema.safeParse(body);
	if (!result.success) {
		const issue = result.error.issues[0];
		const field = issue?.path.join(".");
		const message = field ? `${field}: ${issue?.message}` : "Invalid request";
		return issue && !MALFORMED_ISSUE_CODES.has(issue.code)
			? failure(422, "validation_error", message)
			: failure(400, "malformed_request", message);
	}
	return { ok: true, data: result.data };
}

function failure(
	status: 400 | 422,
	code: string,
	message: string,
): { ok: false; response: Response } {
	return { ok: false, response: errorResponse(status, code, message) };
}
