ALTER TABLE "students" ADD COLUMN "photo" "bytea";--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "photo_thumb" "bytea";--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "photo_type" varchar(32);