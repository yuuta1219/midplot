CREATE TABLE "scenes" (
	"id" text PRIMARY KEY NOT NULL,
	"plot_id" text NOT NULL,
	"beat_no" integer,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"emotion" text DEFAULT '' NOT NULL,
	"conflict" text DEFAULT '' NOT NULL,
	"day" integer,
	"time" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scenes" ADD CONSTRAINT "scenes_plot_id_plots_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."plots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scenes_plot_idx" ON "scenes" USING btree ("plot_id");