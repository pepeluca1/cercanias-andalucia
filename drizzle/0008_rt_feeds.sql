CREATE TABLE "rt_feeds" (
	"area" text PRIMARY KEY NOT NULL,
	"vehicles_url" text DEFAULT '' NOT NULL,
	"trips_url" text DEFAULT '' NOT NULL,
	"alerts_url" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rt_feeds_url_len" CHECK (char_length("rt_feeds"."vehicles_url") <= 500 and char_length("rt_feeds"."trips_url") <= 500 and char_length("rt_feeds"."alerts_url") <= 500)
);
