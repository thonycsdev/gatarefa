import type { Clock } from "../../../../shared/application/clock.ts";
import { DomainError } from "../../../../shared/domain/domain-error.ts";
import { normalizeEmail } from "../../domain/user.ts";
import {
	type IssueSessionDependencies,
	issueSession,
	type SessionTokens,
} from "../issue-session.ts";
import type { IdentityUnitOfWork } from "../ports/identity-repositories.ts";
import type { PasswordHasher } from "../ports/password-hasher.ts";

export type LoginInput = { email: string; password: string };

export type LoginOutput = {
	user: { id: string; name: string; email: string };
	household: { id: string };
	tokens: SessionTokens;
};

export type Login = (input: LoginInput) => Promise<LoginOutput>;

/**
 * Signs a user in with email and password and opens a session for this
 * device (RF-02, RNF-03). Unknown email and wrong password fail the same way
 * and take the same time, so the response never reveals who has an account.
 */
export function login(
	dependencies: IssueSessionDependencies & {
		passwordHasher: PasswordHasher;
		unitOfWork: IdentityUnitOfWork;
		clock: Clock;
	},
): Login {
	const { passwordHasher, unitOfWork, clock } = dependencies;
	let dummyHash: Promise<string> | undefined;

	return async (input) => {
		const email = normalizeEmail(input.email);
		const found = await unitOfWork.run(async ({ users, households }) => {
			const user = await users.findByEmail(email);
			if (!user) return null;
			const householdId = await households.findHouseholdIdOfUser(user.id);
			return householdId ? { user, householdId } : null;
		});

		// With no account, still pay for one bcrypt comparison to keep timing equal.
		dummyHash ??= passwordHasher.hash("timing-equalizer-password");
		const passwordMatches = await passwordHasher.verify(
			input.password,
			found ? found.user.passwordHash : await dummyHash,
		);
		if (!found || !passwordMatches) throw invalidCredentials();

		const { user, householdId } = found;
		const tokens = await unitOfWork.run(({ sessions }) =>
			issueSession(dependencies, sessions, {
				userId: user.id,
				householdId,
				now: clock.now(),
			}),
		);

		return {
			user: { id: user.id, name: user.name, email: user.email },
			household: { id: householdId },
			tokens,
		};
	};
}

function invalidCredentials(): DomainError {
	return new DomainError(
		"invalid_credentials",
		"Email or password is incorrect",
	);
}
