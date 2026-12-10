import { DomainError } from "../../../shared/domain/domain-error.ts";

export type Frequency = "daily" | "weekly" | "biweekly" | "monthly";

const DAYS_BETWEEN_DATES: Record<Exclude<Frequency, "monthly">, number> = {
	daily: 1,
	weekly: 7,
	biweekly: 14,
};

const { compare } = Temporal.PlainDate;

/**
 * How a task repeats (RF-17) and over which period (RF-18).
 * Every date is a local date in the household time zone (RNF-16).
 */
export class Recurrence {
	private constructor(
		readonly frequency: Frequency,
		readonly startDate: Temporal.PlainDate,
		readonly endDate: Temporal.PlainDate | null,
	) {}

	/** Builds a recurrence for a new task, enforcing the period rules of RF-18. */
	static create(
		input: {
			frequency: Frequency;
			startDate?: Temporal.PlainDate;
			endDate?: Temporal.PlainDate;
		},
		today: Temporal.PlainDate,
	): Recurrence {
		const startDate = input.startDate ?? today;
		if (compare(startDate, today) < 0) {
			throw new DomainError(
				"start_date_in_past",
				"The start date cannot be before today",
			);
		}
		const endDate = input.endDate ?? null;
		if (endDate && compare(endDate, startDate) < 0) {
			throw new DomainError(
				"end_date_before_start_date",
				"The end date must be on or after the start date",
			);
		}
		return new Recurrence(input.frequency, startDate, endDate);
	}

	/** Rebuilds a stored recurrence, whose start date may already be in the past. */
	static restore(stored: {
		frequency: Frequency;
		startDate: Temporal.PlainDate;
		endDate: Temporal.PlainDate | null;
	}): Recurrence {
		return new Recurrence(stored.frequency, stored.startDate, stored.endDate);
	}

	/** The dates this recurrence falls on between `from` and `to`, both inclusive, in order. */
	datesBetween(
		from: Temporal.PlainDate,
		to: Temporal.PlainDate,
	): Temporal.PlainDate[] {
		const first = compare(from, this.startDate) < 0 ? this.startDate : from;
		const last =
			this.endDate && compare(this.endDate, to) < 0 ? this.endDate : to;

		const dates: Temporal.PlainDate[] = [];
		for (let n = this.indexNear(first); ; n++) {
			const date = this.nthDate(n);
			if (compare(date, last) > 0) break;
			if (compare(date, first) >= 0) dates.push(date);
		}
		return dates;
	}

	/**
	 * The n-th date of the series, counted from the start date (n = 0).
	 * Monthly dates are always computed from the start date, so a short month
	 * clamps to its last day without shifting the following months.
	 */
	private nthDate(n: number): Temporal.PlainDate {
		if (this.frequency === "monthly") {
			return this.startDate.add({ months: n }, { overflow: "constrain" });
		}
		return this.startDate.add({ days: n * DAYS_BETWEEN_DATES[this.frequency] });
	}

	/** An index whose date is on or before `date`, close to it, so ranges far ahead skip the early series. */
	private indexNear(date: Temporal.PlainDate): number {
		if (this.frequency === "monthly") {
			const { months } = this.startDate.until(date, { largestUnit: "months" });
			return Math.max(0, months - 1);
		}
		const { days } = this.startDate.until(date);
		return Math.max(0, Math.floor(days / DAYS_BETWEEN_DATES[this.frequency]));
	}
}
