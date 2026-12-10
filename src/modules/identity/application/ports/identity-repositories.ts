import type { UnitOfWork } from "../../../../shared/application/unit-of-work.ts";
import type { HouseholdRepository } from "./household-repository.ts";
import type { SessionRepository } from "./session-repository.ts";
import type { UserRepository } from "./user-repository.ts";

export type IdentityRepositories = {
	users: UserRepository;
	households: HouseholdRepository;
	sessions: SessionRepository;
};

export type IdentityUnitOfWork = UnitOfWork<IdentityRepositories>;
