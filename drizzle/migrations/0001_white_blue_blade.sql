CREATE TABLE "records" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"artist_name" text NOT NULL,
	"album_title" text NOT NULL,
	"normalized_artist_name" text NOT NULL,
	"normalized_album_title" text NOT NULL,
	"release_year" integer,
	"format" text DEFAULT '',
	"genres" text[],
	"cover_art_url" text DEFAULT '',
	"discogs_release_id" integer,
	"discogs_master_id" integer,
	"raw_json" jsonb,
	"acquired_at" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "records_user_artist_album_unique" UNIQUE("user_id","normalized_artist_name","normalized_album_title")
);
--> statement-breakpoint
ALTER TABLE "records" ADD CONSTRAINT "records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "records_user_id_idx" ON "records" USING btree ("user_id");