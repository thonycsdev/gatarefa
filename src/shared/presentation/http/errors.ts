export type ErrorBody = {
	error: { code: string; message: string };
};

export function errorResponse(
	status: number,
	code: string,
	message: string,
): Response {
	const body: ErrorBody = { error: { code, message } };
	return Response.json(body, { status });
}
