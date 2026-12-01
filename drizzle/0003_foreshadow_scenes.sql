ALTER TABLE "foreshadows" ADD COLUMN "plant_scene_id" text;--> statement-breakpoint
ALTER TABLE "foreshadows" ADD COLUMN "payoff_scene_id" text;--> statement-breakpoint
ALTER TABLE "foreshadows" ADD CONSTRAINT "foreshadows_plant_scene_id_scenes_id_fk" FOREIGN KEY ("plant_scene_id") REFERENCES "public"."scenes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foreshadows" ADD CONSTRAINT "foreshadows_payoff_scene_id_scenes_id_fk" FOREIGN KEY ("payoff_scene_id") REFERENCES "public"."scenes"("id") ON DELETE set null ON UPDATE no action;