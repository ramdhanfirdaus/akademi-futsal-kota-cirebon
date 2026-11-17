ALTER TABLE "academy_students" ALTER COLUMN "year_join" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "academy_students" ADD COLUMN "registered_on" date DEFAULT (now() at time zone 'Asia/Jakarta')::date NOT NULL;--> statement-breakpoint
-- Existing students: 1 January of their join year (admins can correct it with "Ubah Waktu Registrasi").
UPDATE "academy_students" SET "registered_on" = make_date("year_join", 1, 1) WHERE "year_join" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "is_goalkeeper_class" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ADD COLUMN "school" varchar(255);--> statement-breakpoint
CREATE UNIQUE INDEX "classes_one_goalkeeper_class" ON "classes" USING btree ("is_goalkeeper_class") WHERE "classes"."is_goalkeeper_class" and "classes"."deleted_at" is null;