import type { Clock } from "../../application/clock.ts";

export class SystemClock implements Clock {
	now(): Temporal.Instant {
		return Temporal.Now.instant();
	}
}
