CREATE TABLE "taxi_stops" (
	"id" serial PRIMARY KEY NOT NULL,
	"area" text NOT NULL,
	"name" text,
	"source_id" text,
	"lat" double precision NOT NULL,
	"lon" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "taxi_stops_name_len" CHECK ("taxi_stops"."name" is null or char_length("taxi_stops"."name") <= 120)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "taxi_stops_area_pos" ON "taxi_stops" USING btree ("area","lat","lon");--> statement-breakpoint
CREATE INDEX "taxi_stops_area_idx" ON "taxi_stops" USING btree ("area");