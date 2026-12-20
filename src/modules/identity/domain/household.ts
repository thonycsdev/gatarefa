import { DomainError } from "../../../shared/domain/domain-error.ts";

export type Household = {
	readonly id: string;
	/**
	 * Chosen by the couple; `null` until they name it. The app then shows a
	 * translated default, so no pt-BR text is stored here (RNF-35).
	 */
	readonly name: string | null;
	/** IANA time zone; due dates and weeks are computed in it (RNF-16). */
	readonly timezone: string;
	readonly createdAt: Temporal.Instant;
};

/** Accepts IANA zone names only: a fixed offset such as "-03:00" would ignore daylight saving time. */
export function isValidTimezone(timezone: string): boolean {
	if (/^[+-]/.test(timezone)) return false;
	try {
		Temporal.Now.zonedDateTimeISO(timezone);
		return true;
	} catch {
		return false;
	}
}

/**
 * A household gets the time zone of the device of whoever created it (RF-04).
 * A blank name counts as no name.
 */
export function createHousehold(input: {
	id: string;
	name?: string | null | undefined;
	timezone: string;
	createdAt: Temporal.Instant;
}): Household {
	if (!isValidTimezone(input.timezone)) {
		throw new DomainError(
			"invalid_timezone",
			"Timezone is not a valid IANA zone",
		);
	}
	return {
		id: input.id,
		name: input.name?.trim() || null,
		timezone: input.timezone,
		createdAt: input.createdAt,
	};
}
