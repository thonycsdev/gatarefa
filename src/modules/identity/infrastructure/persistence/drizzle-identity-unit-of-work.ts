import type { Database } from "../../../../shared/infrastructure/database/database-connection.ts";
import type {
	IdentityRepositories,
	IdentityUnitOfWork,
} from "../../application/ports/identity-repositories.ts";
import { DrizzleHouseholdRepository } from "./drizzle-household-repository.ts";
import { DrizzleSessionRepository } from "./drizzle-session-repository.ts";
import { DrizzleUserRepository } from "./drizzle-user-repository.ts";

export class DrizzleIdentityUnitOfWork implements IdentityUnitOfWork {
	constructor(private readonly database: Database) {}

	run<T>(work: (repositories: IdentityRepositories) => Promise<T>): Promise<T> {
		return this.database.transaction((transaction) =>
			work({
				users: new DrizzleUserRepository(transaction),
				households: new DrizzleHouseholdRepository(transaction),
				sessions: new DrizzleSessionRepository(transaction),
			}),
		);
	}
}
