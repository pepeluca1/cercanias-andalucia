CREATE TABLE "feeds" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"nap_dataset_id" integer,
	"source_url" text,
	"signature" text,
	"remote_updated_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"imported_at" timestamp with time zone,
	"valid_from" text,
	"valid_to" text,
	"stops" integer,
	"lines" integer,
	"status" text,
	"message" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"feed_key" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"trigger" text NOT NULL,
	"status" text NOT NULL,
	"message" text
);
