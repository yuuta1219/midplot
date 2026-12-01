CREATE TABLE "beat_characters" (
	"plot_id" text NOT NULL,
	"beat_no" integer NOT NULL,
	"character_id" text NOT NULL,
	CONSTRAINT "beat_characters_plot_id_beat_no_character_id_pk" PRIMARY KEY("plot_id","beat_no","character_id")
);
--> statement-breakpoint
CREATE TABLE "characters" (
	"id" text PRIMARY KEY NOT NULL,
	"plot_id" text NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"reading" text DEFAULT '' NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"color" text DEFAULT '' NOT NULL,
	"one_line" text DEFAULT '' NOT NULL,
	"age" text DEFAULT '' NOT NULL,
	"occupation" text DEFAULT '' NOT NULL,
	"want" text DEFAULT '' NOT NULL,
	"need" text DEFAULT '' NOT NULL,
	"flaw" text DEFAULT '' NOT NULL,
	"secret" text DEFAULT '' NOT NULL,
	"speech" text DEFAULT '' NOT NULL,
	"appearance" text DEFAULT '' NOT NULL,
	"backstory" text DEFAULT '' NOT NULL,
	"arc_start" text DEFAULT '' NOT NULL,
	"arc_end" text DEFAULT '' NOT NULL,
	"memo" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_edges" (
	"id" text PRIMARY KEY NOT NULL,
	"map_id" text NOT NULL,
	"from_id" text NOT NULL,
	"to_id" text NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"mutual" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_nodes" (
	"map_id" text NOT NULL,
	"character_id" text NOT NULL,
	"x" integer NOT NULL,
	"y" integer NOT NULL,
	CONSTRAINT "map_nodes_map_id_character_id_pk" PRIMARY KEY("map_id","character_id")
);
--> statement-breakpoint
CREATE TABLE "relation_maps" (
	"id" text PRIMARY KEY NOT NULL,
	"plot_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" text DEFAULT 'surface' NOT NULL,
	"pov_character_id" text,
	"note" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scene_characters" (
	"scene_id" text NOT NULL,
	"character_id" text NOT NULL,
	CONSTRAINT "scene_characters_scene_id_character_id_pk" PRIMARY KEY("scene_id","character_id")
);
--> statement-breakpoint
ALTER TABLE "scenes" ADD COLUMN "pov_character_id" text;--> statement-breakpoint
ALTER TABLE "beat_characters" ADD CONSTRAINT "beat_characters_plot_id_plots_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."plots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beat_characters" ADD CONSTRAINT "beat_characters_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "characters" ADD CONSTRAINT "characters_plot_id_plots_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."plots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_edges" ADD CONSTRAINT "map_edges_map_id_relation_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."relation_maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_edges" ADD CONSTRAINT "map_edges_from_id_characters_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_edges" ADD CONSTRAINT "map_edges_to_id_characters_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_nodes" ADD CONSTRAINT "map_nodes_map_id_relation_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."relation_maps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_nodes" ADD CONSTRAINT "map_nodes_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relation_maps" ADD CONSTRAINT "relation_maps_plot_id_plots_id_fk" FOREIGN KEY ("plot_id") REFERENCES "public"."plots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relation_maps" ADD CONSTRAINT "relation_maps_pov_character_id_characters_id_fk" FOREIGN KEY ("pov_character_id") REFERENCES "public"."characters"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scene_characters" ADD CONSTRAINT "scene_characters_scene_id_scenes_id_fk" FOREIGN KEY ("scene_id") REFERENCES "public"."scenes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scene_characters" ADD CONSTRAINT "scene_characters_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "characters_plot_idx" ON "characters" USING btree ("plot_id");--> statement-breakpoint
CREATE INDEX "map_edges_map_idx" ON "map_edges" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "relation_maps_plot_idx" ON "relation_maps" USING btree ("plot_id");