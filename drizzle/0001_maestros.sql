CREATE TABLE "area_modes" (
	"area_id" text NOT NULL,
	"mode_id" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "area_modes_area_id_mode_id_pk" PRIMARY KEY("area_id","mode_id")
);
--> statement-breakpoint
CREATE TABLE "areas" (
	"id" text PRIMARY KEY NOT NULL,
	"default_name" text NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"sort_order" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "areas_name_len" CHECK (char_length("areas"."name") between 1 and 40)
);
--> statement-breakpoint
CREATE TABLE "modes" (
	"id" text PRIMARY KEY NOT NULL,
	"default_name" text NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"sort_order" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "modes_name_len" CHECK (char_length("modes"."name") between 1 and 40)
);
--> statement-breakpoint
ALTER TABLE "area_modes" ADD CONSTRAINT "area_modes_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "area_modes" ADD CONSTRAINT "area_modes_mode_id_modes_id_fk" FOREIGN KEY ("mode_id") REFERENCES "public"."modes"("id") ON DELETE no action ON UPDATE no action;