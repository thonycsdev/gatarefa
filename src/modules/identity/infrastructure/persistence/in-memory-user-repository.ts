import type { UserRepository } from "../../application/ports/user-repository.ts";
import { emailAlreadyRegistered, type User } from "../../domain/user.ts";

export class InMemoryUserRepository implements UserRepository {
	readonly users = new Map<string, User>();

	async findByEmail(email: string): Promise<User | null> {
		for (const user of this.users.values()) {
			if (user.email === email) return user;
		}
		return null;
	}

	async findById(id: string): Promise<User | null> {
		return this.users.get(id) ?? null;
	}

	async add(user: User): Promise<void> {
		if (await this.findByEmail(user.email)) throw emailAlreadyRegistered();
		this.users.set(user.id, user);
	}
}
