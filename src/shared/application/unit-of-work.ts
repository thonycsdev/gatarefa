/**
 * Runs a unit of work atomically: every write made through the given
 * repositories is committed together, or none is when `work` throws.
 */
export interface UnitOfWork<TRepositories> {
	run<T>(work: (repositories: TRepositories) => Promise<T>): Promise<T>;
}
