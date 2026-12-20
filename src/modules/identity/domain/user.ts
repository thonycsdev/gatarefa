import { DomainError } from "../../../shared/domain/domain-error.ts";

export type User = {
	readonly id: string;
	readonly name: string;
	readonly email: string;
	readonly passwordHash: string;
	/** When the user accepted the Terms of Use and Privacy Policy (RNF-11). */
	readonly termsAcceptedAt: Temporal.Instant;
	readonly createdAt: Temporal.Instant;
};

export const MIN_PASSWORD_LENGTH = 8;
/** bcrypt ignores every byte after the 72nd, so longer passwords are refused. */
export const MAX_PASSWORD_BYTES = 72;

/** Emails are compared case-insensitively, so they are stored trimmed and lowercased (RF-01). */
export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

/** Checks the plain password before hashing (RF-01, RNF-02). */
export function assertValidPassword(password: string): void {
	if (password.length < MIN_PASSWORD_LENGTH) {
		throw new DomainError(
			"password_too_short",
			`Password must have at least ${MIN_PASSWORD_LENGTH} characters`,
		);
	}
	if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
		throw new DomainError(
			"password_too_long",
			`Password must have at most ${MAX_PASSWORD_BYTES} bytes`,
		);
	}
}

/** Signing up requires accepting the Terms of Use and Privacy Policy (RNF-11). */
export function assertTermsAccepted(acceptedTerms: boolean | undefined): void {
	if (acceptedTerms !== true) {
		throw new DomainError(
			"terms_not_accepted",
			"The Terms of Use and Privacy Policy must be accepted",
		);
	}
}

export function createUser(input: {
	id: string;
	name: string;
	email: string;
	passwordHash: string;
	termsAcceptedAt: Temporal.Instant;
	createdAt: Temporal.Instant;
}): User {
	const name = input.name.trim();
	if (name === "") {
		throw new DomainError("invalid_name", "Name must not be empty");
	}
	return {
		id: input.id,
		name,
		email: normalizeEmail(input.email),
		passwordHash: input.passwordHash,
		termsAcceptedAt: input.termsAcceptedAt,
		createdAt: input.createdAt,
	};
}

export function emailAlreadyRegistered(): DomainError {
	return new DomainError(
		"email_already_registered",
		"An account with this email already exists",
	);
}
