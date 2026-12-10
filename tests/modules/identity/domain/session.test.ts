import { describe, expect, test } from "bun:test";
import {
	createSession,
	isSessionActive,
	revokeSession,
	rotateSession,
} from "@/modules/identity/domain/session.ts";

test("a new session expires 30 days after creation and is not revoked (RNF-03)", () => {
	const now = Temporal.Instant.from("2026-12-10T12:00:00Z");

	const session = createSession({
		id: "id-1",
		userId: "user-1",
		refreshTokenHash: "hash",
		now,
	});

	expect(session.createdAt).toEqual(now);
	expect(session.expiresAt).toEqual(
		Temporal.Instant.from("2027-01-09T12:00:00Z"),
	);
	expect(session.revokedAt).toBeNull();
});

describe("session lifecycle", () => {
	const now = Temporal.Instant.from("2026-12-10T12:00:00Z");
	const session = createSession({
		id: "s-1",
		userId: "u-1",
		refreshTokenHash: "old",
		now,
	});

	test("is active until it expires", () => {
		expect(isSessionActive(session, now)).toBe(true);
		expect(
			isSessionActive(session, session.expiresAt.subtract({ seconds: 1 })),
		).toBe(true);
		expect(isSessionActive(session, session.expiresAt)).toBe(false);
	});

	test("is inactive once revoked", () => {
		expect(isSessionActive(revokeSession(session, now), now)).toBe(false);
	});

	test("keeps the first revocation time when revoked twice", () => {
		const later = now.add({ hours: 1 });

		expect(revokeSession(revokeSession(session, now), later).revokedAt).toEqual(
			now,
		);
	});

	test("rotation swaps the hash and restarts the 30-day window (RF-02)", () => {
		const later = now.add({ hours: 24 * 20 });

		const rotated = rotateSession(session, "new", later);

		expect(rotated.refreshTokenHash).toBe("new");
		expect(rotated.expiresAt).toEqual(later.add({ hours: 720 }));
		expect(rotated.id).toBe(session.id);
		expect(rotated.createdAt).toEqual(session.createdAt);
	});
});
