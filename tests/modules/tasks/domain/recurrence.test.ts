import { describe, expect, test } from "bun:test";
import { Recurrence } from "@/modules/tasks/domain/recurrence.ts";
import { DomainError } from "@/shared/domain/domain-error.ts";

const date = (iso: string) => Temporal.PlainDate.from(iso);
const isoDates = (dates: Temporal.PlainDate[]) =>
	dates.map((d) => d.toString());

describe("Recurrence.create (RF-18)", () => {
	const today = date("2026-12-10");

	test("defaults the start date to today", () => {
		const recurrence = Recurrence.create({ frequency: "daily" }, today);

		expect(recurrence.startDate.toString()).toBe("2026-12-10");
	});

	test("repeats indefinitely without an end date", () => {
		const recurrence = Recurrence.create({ frequency: "daily" }, today);

		expect(recurrence.endDate).toBeNull();
	});

	test("rejects a start date before today", () => {
		const create = () =>
			Recurrence.create(
				{ frequency: "daily", startDate: date("2026-12-09") },
				today,
			);

		expect(create).toThrow(DomainError);
		expect(create).toThrow(
			expect.objectContaining({ code: "start_date_in_past" }),
		);
	});

	test("rejects an end date before the start date", () => {
		const create = () =>
			Recurrence.create(
				{
					frequency: "daily",
					startDate: date("2026-12-15"),
					endDate: date("2026-12-14"),
				},
				today,
			);

		expect(create).toThrow(
			expect.objectContaining({ code: "end_date_before_start_date" }),
		);
	});

	test("accepts an end date equal to the start date", () => {
		const recurrence = Recurrence.create(
			{
				frequency: "daily",
				startDate: date("2026-12-15"),
				endDate: date("2026-12-15"),
			},
			today,
		);

		expect(
			isoDates(recurrence.datesBetween(today, date("2026-12-31"))),
		).toEqual(["2026-12-15"]);
	});
});

describe("Recurrence.datesBetween (RF-17)", () => {
	const restore = (
		frequency: "daily" | "weekly" | "biweekly" | "monthly",
		startDate: string,
		endDate?: string,
	) =>
		Recurrence.restore({
			frequency,
			startDate: date(startDate),
			endDate: endDate ? date(endDate) : null,
		});

	test("daily repeats every day starting on the start date", () => {
		const dates = restore("daily", "2026-12-10").datesBetween(
			date("2026-12-08"),
			date("2026-12-13"),
		);

		expect(isoDates(dates)).toEqual([
			"2026-12-10",
			"2026-12-11",
			"2026-12-12",
			"2026-12-13",
		]);
	});

	test("weekly repeats every 7 days on the start date's weekday", () => {
		const dates = restore("weekly", "2026-12-03").datesBetween(
			date("2026-12-04"),
			date("2026-12-31"),
		);

		expect(isoDates(dates)).toEqual([
			"2026-12-10",
			"2026-12-17",
			"2026-12-24",
			"2026-12-31",
		]);
	});

	test("biweekly repeats every 14 days from the start date", () => {
		const dates = restore("biweekly", "2026-12-03").datesBetween(
			date("2026-12-03"),
			date("2027-01-31"),
		);

		expect(isoDates(dates)).toEqual([
			"2026-12-03",
			"2026-12-17",
			"2026-12-31",
			"2027-01-14",
			"2027-01-28",
		]);
	});

	test("monthly repeats on the start date's day of month", () => {
		const dates = restore("monthly", "2026-12-15").datesBetween(
			date("2026-12-01"),
			date("2027-03-31"),
		);

		expect(isoDates(dates)).toEqual([
			"2026-12-15",
			"2027-01-15",
			"2027-02-15",
			"2027-03-15",
		]);
	});

	test("monthly uses the last day of short months, then returns to the reference day", () => {
		const dates = restore("monthly", "2027-01-31").datesBetween(
			date("2027-01-01"),
			date("2027-05-31"),
		);

		expect(isoDates(dates)).toEqual([
			"2027-01-31",
			"2027-02-28",
			"2027-03-31",
			"2027-04-30",
			"2027-05-31",
		]);
	});

	test("monthly falls on February 29 in leap years", () => {
		const dates = restore("monthly", "2027-12-30").datesBetween(
			date("2028-02-01"),
			date("2028-03-31"),
		);

		expect(isoDates(dates)).toEqual(["2028-02-29", "2028-03-30"]);
	});

	test("the end date is the last possible occurrence day", () => {
		const dates = restore("daily", "2026-12-10", "2026-12-12").datesBetween(
			date("2026-12-10"),
			date("2026-12-31"),
		);

		expect(isoDates(dates)).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
	});

	test("returns nothing for a range entirely after the end date", () => {
		const dates = restore("daily", "2026-12-10", "2026-12-12").datesBetween(
			date("2026-12-13"),
			date("2026-12-31"),
		);

		expect(dates).toEqual([]);
	});

	test("keeps the schedule anchored to the start date for ranges far ahead", () => {
		const dates = restore("weekly", "2026-12-03").datesBetween(
			date("2030-01-01"),
			date("2030-01-14"),
		);

		expect(isoDates(dates)).toEqual(["2030-01-03", "2030-01-10"]);
		expect(dates.every((d) => d.dayOfWeek === 4)).toBe(true);
	});

	test("monthly stays on the reference day for ranges far ahead", () => {
		const dates = restore("monthly", "2027-01-31").datesBetween(
			date("2030-02-01"),
			date("2030-03-31"),
		);

		expect(isoDates(dates)).toEqual(["2030-02-28", "2030-03-31"]);
	});
});
