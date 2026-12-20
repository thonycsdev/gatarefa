-- Accounts created before RNF-11 only exist in development databases (no release yet); they take their creation date.
ALTER TABLE "users" ADD COLUMN "terms_accepted_at" timestamp with time zone;--> statement-breakpoint
UPDATE "users" SET "terms_accepted_at" = "created_at";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "terms_accepted_at" SET NOT NULL;
