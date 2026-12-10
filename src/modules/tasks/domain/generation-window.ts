import type { Recurrence } from "./recurrence.ts";

/** There are always this many days of occurrences ahead, today included (RN-03). */
export const GENERATION_WINDOW_DAYS = 14;

/**
 * The occurrence dates still missing from the generation window (RN-03).
 *
 * `lastGeneratedDate` is the latest recurrence date already generated, as
 * scheduled by the rule (not as moved by a postponement). A paused task
 * generates nothing; once reactivated it resumes from today on its original
 * schedule, without catching up on the dates it missed (RN-15).
 */
export function datesToGenerate(
	recurrence: Recurrence,
	state: {
		today: Temporal.PlainDate;
		isPaused: boolean;
		lastGeneratedDate: Temporal.PlainDate | null;
	},
): Temporal.PlainDate[] {
	if (state.isPaused) return [];

	const { today, lastGeneratedDate } = state;
	const windowEnd = today.add({ days: GENERATION_WINDOW_DAYS - 1 });
	const dayAfterLast = lastGeneratedDate?.add({ days: 1 });
	const from =
		dayAfterLast && Temporal.PlainDate.compare(dayAfterLast, today) > 0
			? dayAfterLast
			: today;

	return recurrence.datesBetween(from, windowEnd);
}
