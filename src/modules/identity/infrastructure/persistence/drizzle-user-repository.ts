import { eq, type SQL } from "drizzle-orm";
import type { UserRepository } from "../../application/ports/user-repository.ts";
import { emailAlreadyRegistered, type User } from "../../domain/user.ts";
import type { DrizzleExecutor } from "./drizzle-identity-database.ts";
import { toDate, toInstant } from "./instant-mapping.ts";
import { USERS_EMAIL_UNIQUE, users } from "./schema.ts";

const UNIQUE_VIOLATION = "23505";

export class DrizzleUserRepository implements UserRepository {
	constructor(private readonly database: DrizzleExecutor) {}

	findByEmail(email: string): Promise<User | null> {
		return this.findOne(eq(users.email, email));
	}

	findById(id: string): Promise<User | null> {
		return this.findOne(eq(users.id, id));
	}

	private async findOne(condition: SQL): Promise<User | null> {
		const [row] = await this.database
			.select()
			.from(users)
			.where(condition)
			.limit(1);
		return row
			? {
					...row,
					termsAcceptedAt: toInstant(row.termsAcceptedAt),
					createdAt: toInstant(row.createdAt),
				}
			: null;
	}

	async add(user: User): Promise<void> {
		try {
			await this.database.insert(users).values({
				...user,
				termsAcceptedAt: toDate(user.termsAcceptedAt),
				createdAt: toDate(user.createdAt),
			});
		} catch (error) {
			if (isEmailUniqueViolation(error)) throw emailAlreadyRegistered();
			throw error;
		}
	}
}

/** Drizzle wraps the driver error in `cause`; Bun reports the SQLSTATE in `errno`. */
function isEmailUniqueViolation(error: unknown): boolean {
	const cause = error instanceof Error ? error.cause : undefined;
	if (!(cause instanceof Bun.SQL.PostgresError)) return false;
	return (
		cause.errno === UNIQUE_VIOLATION && cause.constraint === USERS_EMAIL_UNIQUE
	);
}
