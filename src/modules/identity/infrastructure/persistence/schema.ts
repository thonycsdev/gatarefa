import {
	index,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) =>
	timestamp(name, { withTimezone: true, mode: "date" }).notNull();

export const USERS_EMAIL_UNIQUE = "users_email_unique";

export const users = pgTable("users", {
	id: uuid("id").primaryKey(),
	name: text("name").notNull(),
	/** Stored normalized (trimmed, lowercase), so a plain unique constraint is case-insensitive. */
	email: text("email").notNull().unique(USERS_EMAIL_UNIQUE),
	passwordHash: text("password_hash").notNull(),
	termsAcceptedAt: instant("terms_accepted_at"),
	createdAt: instant("created_at"),
});

export const households = pgTable("households", {
	id: uuid("id").primaryKey(),
	/** Null until the couple names the household; the app shows a translated default. */
	name: text("name"),
	timezone: text("timezone").notNull(),
	createdAt: instant("created_at"),
});

export const householdMembers = pgTable(
	"household_members",
	{
		householdId: uuid("household_id")
			.notNull()
			.references(() => households.id, { onDelete: "cascade" }),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		role: text("role", { enum: ["owner", "partner"] }).notNull(),
		joinedAt: instant("joined_at"),
	},
	(table) => [primaryKey({ columns: [table.householdId, table.userId] })],
);

/** One row per signed-in device; only the SHA-256 of the refresh token is kept (RNF-03). */
export const sessions = pgTable(
	"sessions",
	{
		id: uuid("id").primaryKey(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		refreshTokenHash: text("refresh_token_hash").notNull().unique(),
		createdAt: instant("created_at"),
		expiresAt: instant("expires_at"),
		revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
	},
	(table) => [index("sessions_user_id_index").on(table.userId)],
);

/** Refresh tokens already rotated out; seeing one again means it leaked, and its session is revoked (RNF-03). */
export const retiredRefreshTokens = pgTable(
	"retired_refresh_tokens",
	{
		tokenHash: text("token_hash").primaryKey(),
		sessionId: uuid("session_id")
			.notNull()
			.references(() => sessions.id, { onDelete: "cascade" }),
		retiredAt: instant("retired_at"),
	},
	(table) => [
		index("retired_refresh_tokens_session_id_index").on(table.sessionId),
	],
);
