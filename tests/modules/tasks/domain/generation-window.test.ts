import { describe, expect, test } from "bun:test";
import { datesToGenerate } from "@/modules/tasks/domain/generation-window.ts";
import { Recurrence } from "@/modules/tasks/domain/recurrence.ts";

const date = (iso: string) => Temporal.PlainDate.from(iso);
const isoDates = (dates: Temporal.PlainDate[]) =>
	dates.map((d) => d.toString());

const daily = Recurrence.restore({
	frequency: "daily",
	startDate: date("2026-12-01"),
	endDate: null,
});

describe("datesToGenerate (RN-03, RN-15)", () => {
	test("fills a 14-day window starting today for a new task", () => {
		const dates = datesToGenerate(daily, {
			today: date("2026-12-10"),
			isPaused: false,
			lastGeneratedDate: null,
		});

		expect(dates).toHaveLength(14);
		expect(dates[0]?.toString()).toBe("2026-12-10");
		expect(dates.at(-1)?.toString()).toBe("2026-12-23");
	});

	test("tops up only the days missing from the window", () => {
		const dates = datesToGenerate(daily, {
			today: date("2026-12-11"),
			isPaused: false,
			lastGeneratedDate: date("2026-12-23"),
		});

		expect(isoDates(dates)).toEqual(["2026-12-24"]);
	});

	test("generates nothing when the window is already full", () => {
		const dates = datesToGenerate(daily, {
			today: date("2026-12-10"),
			isPaused: false,
			lastGeneratedDate: date("2026-12-23"),
		});

		expect(dates).toEqual([]);
	});

	test("never generates dates in the past after missed runs", () => {
		const dates = datesToGenerate(daily, {
			today: date("2026-12-20"),
			isPaused: false,
			lastGeneratedDate: date("2026-12-05"),
		});

		expect(dates[0]?.toString()).toBe("2026-12-20");
		expect(dates).toHaveLength(14);
	});

	test("only includes dates the recurrence falls on", () => {
		const weekly = Recurrence.restore({
			frequency: "weekly",
			startDate: date("2026-12-03"),
			endDate: null,
		});

		const dates = datesToGenerate(weekly, {
			today: date("2026-12-10"),
			isPaused: false,
			lastGeneratedDate: null,
		});

		expect(isoDates(dates)).toEqual(["2026-12-10", "2026-12-17"]);
	});

	test("generates nothing while the task is paused", () => {
		const dates = datesToGenerate(daily, {
			today: date("2026-12-10"),
			isPaused: true,
			lastGeneratedDate: date("2026-12-05"),
		});

		expect(dates).toEqual([]);
	});

	test("resumes from today once reactivated, keeping the original schedule", () => {
		const weekly = Recurrence.restore({
			frequency: "weekly",
			startDate: date("2026-11-02"),
			endDate: null,
		});

		const dates = datesToGenerate(weekly, {
			today: date("2026-12-10"),
			isPaused: false,
			lastGeneratedDate: date("2026-11-16"),
		});

		expect(isoDates(dates)).toEqual(["2026-12-14", "2026-12-21"]);
	});

	test("stops at the end date", () => {
		const ending = Recurrence.restore({
			frequency: "daily",
			startDate: date("2026-12-01"),
			endDate: date("2026-12-12"),
		});

		const dates = datesToGenerate(ending, {
			today: date("2026-12-10"),
			isPaused: false,
			lastGeneratedDate: null,
		});

		expect(isoDates(dates)).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
	});
});
