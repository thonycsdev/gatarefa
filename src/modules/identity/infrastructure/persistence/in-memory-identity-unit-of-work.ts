import type {
	IdentityRepositories,
	IdentityUnitOfWork,
} from "../../application/ports/identity-repositories.ts";
import { InMemoryHouseholdRepository } from "./in-memory-household-repository.ts";
import { InMemorySessionRepository } from "./in-memory-session-repository.ts";
import { InMemoryUserRepository } from "./in-memory-user-repository.ts";

/**
 * Runs work directly on in-memory repositories. On failure it restores the
 * state from before the call, so tests see the same all-or-nothing behaviour
 * as a database transaction.
 */
export class InMemoryIdentityUnitOfWork implements IdentityUnitOfWork {
	readonly users = new InMemoryUserRepository();
	readonly households = new InMemoryHouseholdRepository();
	readonly sessions = new InMemorySessionRepository();

	async run<T>(
		work: (repositories: IdentityRepositories) => Promise<T>,
	): Promise<T> {
		const users = new Map(this.users.users);
		const households = new Map(this.households.households);
		const members = [...this.households.members];
		const sessions = new Map(this.sessions.sessions);
		const retiredTokens = new Map(this.sessions.retiredTokens);
		try {
			return await work({
				users: this.users,
				households: this.households,
				sessions: this.sessions,
			});
		} catch (error) {
			replace(this.users.users, users);
			replace(this.households.households, households);
			this.households.members.splice(0, Infinity, ...members);
			replace(this.sessions.sessions, sessions);
			replace(this.sessions.retiredTokens, retiredTokens);
			throw error;
		}
	}
}

function replace<K, V>(target: Map<K, V>, source: Map<K, V>): void {
	target.clear();
	for (const [key, value] of source) target.set(key, value);
}
