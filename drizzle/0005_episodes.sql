CREATE TABLE "episodes" (
	"id" text PRIMARY KEY NOT NULL,
	"chapter_id" text NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"beat_no" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chapters" ADD COLUMN "act" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "episodes" ADD CONSTRAINT "episodes_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "episodes_chapter_idx" ON "episodes" USING btree ("chapter_id");--> statement-breakpoint
-- いまの章の本文を、同じ名前の話として移す。章の幕は、章のビートから決める（なければ第一幕）
UPDATE "chapters" SET "act" = CASE WHEN "beat_no" BETWEEN 6 AND 12 THEN 2 WHEN "beat_no" BETWEEN 13 AND 15 THEN 3 ELSE 1 END;--> statement-breakpoint
INSERT INTO "episodes" ("id", "chapter_id", "position", "title", "body", "beat_no", "created_at", "updated_at")
  SELECT gen_random_uuid()::text, "id", 1, "title", "body", "beat_no", "created_at", "updated_at" FROM "chapters";
