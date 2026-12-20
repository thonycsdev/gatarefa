import type { Clock } from "../../../../shared/application/clock.ts";
import type { IdGenerator } from "../../../../shared/application/id-generator.ts";
import { createHousehold } from "../../domain/household.ts";
import {
	assertTermsAccepted,
	assertValidPassword,
	createUser,
	emailAlreadyRegistered,
	normalizeEmail,
} from "../../domain/user.ts";
import {
	type IssueSessionDependencies,
	issueSession,
	type SessionTokens,
} from "../issue-session.ts";
import type { IdentityUnitOfWork } from "../ports/identity-repositories.ts";
import type { PasswordHasher } from "../ports/password-hasher.ts";

export type RegisterUserInput = {
	name: string;
	email: string;
	password: string;
	timezone: string;
	/** Must be `true`; the acceptance instant is stored (RNF-11). */
	acceptedTerms?: boolean | undefined;
	/** Optional; without it the household has no name yet. */
	householdName?: string | null | undefined;
};

export type RegisterUserOutput = {
	user: { id: string; name: string; email: string };
	household: { id: string; name: string | null; timezone: string };
	tokens: SessionTokens;
};

export type RegisterUser = (
	input: RegisterUserInput,
) => Promise<RegisterUserOutput>;

/**
 * Creates an account and its household, with the new user as `owner`
 * (RF-01, RF-04), and signs the new user in on this device (RF-02, RNF-03).
 * The password is stored only as a hash (RNF-02), and the acceptance of the
 * Terms of Use is recorded with its date (RNF-11).
 */
export function registerUser(
	dependencies: IssueSessionDependencies & {
		passwordHasher: PasswordHasher;
		unitOfWork: IdentityUnitOfWork;
		clock: Clock;
		idGenerator: IdGenerator;
	},
): RegisterUser {
	const { passwordHasher, unitOfWork, clock, idGenerator } = dependencies;

	return async (input) => {
		assertTermsAccepted(input.acceptedTerms);
		assertValidPassword(input.password);
		const now = clock.now();
		const email = normalizeEmail(input.email);
		const household = createHousehold({
			id: idGenerator.generate(),
			name: input.householdName,
			timezone: input.timezone,
			createdAt: now,
		});

		// Checked before the slow hash; the unique index still catches a concurrent signup.
		const existing = await unitOfWork.run(({ users }) =>
			users.findByEmail(email),
		);
		if (existing) throw emailAlreadyRegistered();

		const user = createUser({
			id: idGenerator.generate(),
			name: input.name,
			email,
			passwordHash: await passwordHasher.hash(input.password),
			termsAcceptedAt: now,
			createdAt: now,
		});

		const tokens = await unitOfWork.run(
			async ({ users, households, sessions }) => {
				await users.add(user);
				await households.add(household);
				await households.addMember({
					householdId: household.id,
					userId: user.id,
					role: "owner",
					joinedAt: now,
				});
				return issueSession(dependencies, sessions, {
					userId: user.id,
					householdId: household.id,
					now,
				});
			},
		);

		return {
			user: { id: user.id, name: user.name, email: user.email },
			household: {
				id: household.id,
				name: household.name,
				timezone: household.timezone,
			},
			tokens,
		};
	};
}
