CREATE TYPE "public"."actor" AS ENUM('client', 'admin', 'system');--> statement-breakpoint
CREATE TYPE "public"."booking_status" AS ENUM('pending', 'accepted', 'confirmed', 'completed', 'no_show', 'declined', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."reschedule_status" AS ENUM('pending', 'approved', 'declined');--> statement-breakpoint
CREATE TABLE "blocked_dates" (
	"date" date PRIMARY KEY NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "booking_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" uuid NOT NULL,
	"type" text NOT NULL,
	"actor" "actor" NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ref" text NOT NULL,
	"status" "booking_status" DEFAULT 'pending' NOT NULL,
	"date" date NOT NULL,
	"shoot_type" text NOT NULL,
	"location" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"portfolio_opt_out" boolean DEFAULT false NOT NULL,
	"terms_version_id" integer NOT NULL,
	"package_id" text NOT NULL,
	"package_name" text NOT NULL,
	"package_price" integer NOT NULL,
	"package_hours" numeric(4, 2) NOT NULL,
	"package_photos" integer NOT NULL,
	"add_ons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"est_total_min" integer NOT NULL,
	"est_total_max" integer NOT NULL,
	"agreed_total" integer,
	"deposit_amount" integer,
	"accepted_at" timestamp with time zone,
	"deposit_received_at" timestamp with time zone,
	"deposit_method" text,
	"balance_paid_at" timestamp with time zone,
	"reschedule_count" integer DEFAULT 0 NOT NULL,
	"cancelled_by" "actor",
	"cancel_reason" text,
	"cancelled_at" timestamp with time zone,
	"refund_due" boolean DEFAULT false NOT NULL,
	"refunded_at" timestamp with time zone,
	"manage_token_hash" text NOT NULL,
	"admin_note" text DEFAULT '' NOT NULL,
	"created_ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_ref_unique" UNIQUE("ref")
);
--> statement-breakpoint
CREATE TABLE "reschedule_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"status" "reschedule_status" DEFAULT 'pending' NOT NULL,
	"requires_new_deposit" boolean DEFAULT false NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "booking_events" ADD CONSTRAINT "booking_events_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_terms_version_id_terms_versions_id_fk" FOREIGN KEY ("terms_version_id") REFERENCES "public"."terms_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reschedule_requests" ADD CONSTRAINT "reschedule_requests_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_events_booking" ON "booking_events" USING btree ("booking_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_shoot_per_day" ON "bookings" USING btree ("date") WHERE "bookings"."status" in ('accepted', 'confirmed');--> statement-breakpoint
CREATE INDEX "bookings_status_date" ON "bookings" USING btree ("status","date");--> statement-breakpoint
CREATE UNIQUE INDEX "one_pending_reschedule" ON "reschedule_requests" USING btree ("booking_id") WHERE "reschedule_requests"."status" = 'pending';