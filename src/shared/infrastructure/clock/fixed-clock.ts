import type { Clock } from "../../application/clock.ts";

export class FixedClock implements Clock {
	constructor(private readonly instant: Temporal.Instant) {}

	now(): Temporal.Instant {
		return this.instant;
	}
}
