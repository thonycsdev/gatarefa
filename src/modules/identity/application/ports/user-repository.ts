import type { User } from "../../domain/user.ts";

export interface UserRepository {
	/** Looks a user up by an already normalized email. */
	findByEmail(email: string): Promise<User | null>;
	findById(id: string): Promise<User | null>;
	/** Throws `DomainError("email_already_registered")` when the email is taken. */
	add(user: User): Promise<void>;
}
