CREATE SCHEMA "tide";
--> statement-breakpoint
CREATE TABLE "tide"."accounts" (
	"user_id" uuid,
	"id" uuid,
	"x_user_id" text,
	"handle" text NOT NULL,
	"colour" text NOT NULL,
	"role" text DEFAULT 'main' NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "accounts_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."actions" (
	"user_id" uuid,
	"account_id" uuid NOT NULL,
	"capture_id" uuid,
	"record" integer,
	"kind" text NOT NULL,
	"x_post_id" text,
	"x_user_id" text,
	"text" text,
	"made_post_id" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "actions_pkey" PRIMARY KEY("user_id","capture_id","record")
);
--> statement-breakpoint
CREATE TABLE "tide"."browsing_sessions" (
	"user_id" uuid,
	"account_id" uuid,
	"capture_id" uuid,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone NOT NULL,
	"pages" integer NOT NULL,
	"read" integer NOT NULL,
	"engaged" integer NOT NULL,
	CONSTRAINT "browsing_sessions_pkey" PRIMARY KEY("user_id","capture_id","account_id","started_at")
);
--> statement-breakpoint
CREATE TABLE "tide"."clicks" (
	"user_id" uuid,
	"account_id" uuid NOT NULL,
	"capture_id" uuid,
	"record" integer,
	"kind" text NOT NULL,
	"x_post_id" text,
	"handle" text,
	"href" text,
	"label" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "clicks_pkey" PRIMARY KEY("user_id","capture_id","record")
);
--> statement-breakpoint
CREATE TABLE "tide"."searches" (
	"user_id" uuid,
	"account_id" uuid NOT NULL,
	"capture_id" uuid,
	"record" integer,
	"query" text NOT NULL,
	"product" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "searches_pkey" PRIMARY KEY("user_id","capture_id","record")
);
--> statement-breakpoint
CREATE TABLE "tide"."video_watches" (
	"user_id" uuid,
	"account_id" uuid,
	"capture_id" uuid,
	"x_post_id" text,
	"plays" integer NOT NULL,
	"furthest_s" real NOT NULL,
	"duration_s" real,
	"ended" boolean NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "video_watches_pkey" PRIMARY KEY("user_id","capture_id","account_id","x_post_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."views" (
	"user_id" uuid,
	"account_id" uuid NOT NULL,
	"capture_id" uuid,
	"record" integer,
	"x_post_id" text,
	"dwell_ms" integer NOT NULL,
	"page_url" text,
	"at" timestamp with time zone,
	CONSTRAINT "views_pkey" PRIMARY KEY("user_id","capture_id","record","x_post_id","at")
);
--> statement-breakpoint
CREATE TABLE "tide"."model_spend" (
	"user_id" uuid,
	"day" text,
	"job" text,
	"model" text,
	"calls" integer DEFAULT 0 NOT NULL,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_read_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_write_tokens" bigint DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "model_spend_pkey" PRIMARY KEY("user_id","day","job","model")
);
--> statement-breakpoint
CREATE TABLE "tide"."account_daily" (
	"user_id" uuid,
	"account_id" uuid,
	"day" timestamp with time zone,
	"metric" text,
	"verified" boolean,
	"count" integer NOT NULL,
	"reported_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "account_daily_pkey" PRIMARY KEY("user_id","account_id","day","metric","verified")
);
--> statement-breakpoint
CREATE TABLE "tide"."audience_breakdown" (
	"user_id" uuid,
	"account_id" uuid,
	"day" timestamp with time zone,
	"dimension" text,
	"value" text,
	"metric" text,
	"count" integer NOT NULL,
	"reported_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "audience_breakdown_pkey" PRIMARY KEY("user_id","account_id","day","dimension","value","metric")
);
--> statement-breakpoint
CREATE TABLE "tide"."audience_hourly" (
	"user_id" uuid,
	"account_id" uuid,
	"hour" timestamp with time zone,
	"metric" text,
	"count" integer NOT NULL,
	"reported_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "audience_hourly_pkey" PRIMARY KEY("user_id","account_id","hour","metric")
);
--> statement-breakpoint
CREATE TABLE "tide"."post_analytics" (
	"user_id" uuid,
	"account_id" uuid,
	"x_post_id" text,
	"captured_at" timestamp with time zone,
	"impressions" integer NOT NULL,
	"metrics" jsonb NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "post_analytics_pkey" PRIMARY KEY("user_id","account_id","x_post_id","captured_at")
);
--> statement-breakpoint
CREATE TABLE "tide"."video_daily" (
	"user_id" uuid,
	"account_id" uuid,
	"day" timestamp with time zone,
	"metric" text,
	"count" integer NOT NULL,
	"reported_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "video_daily_pkey" PRIMARY KEY("user_id","account_id","day","metric")
);
--> statement-breakpoint
CREATE TABLE "tide"."conversation_messages" (
	"user_id" uuid,
	"conversation_id" uuid,
	"id" uuid,
	"role" text NOT NULL,
	"parts" jsonb NOT NULL,
	"model" text,
	"usage" jsonb,
	"untrusted" boolean DEFAULT false NOT NULL,
	"interrupted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "conversation_messages_pkey" PRIMARY KEY("user_id","conversation_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."conversations" (
	"user_id" uuid,
	"id" uuid,
	"surface" text NOT NULL,
	"account_id" uuid,
	"subject" jsonb,
	"intent" text,
	"title" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "conversations_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."audit_events" (
	"user_id" uuid,
	"id" uuid,
	"kind" text NOT NULL,
	"summary" text NOT NULL,
	"from" text NOT NULL,
	"ip_hash" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "audit_events_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."morning_briefs" (
	"user_id" uuid,
	"day" text,
	"text" text NOT NULL,
	"model" text NOT NULL,
	"generated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "morning_briefs_pkey" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "tide"."capture_operations" (
	"user_id" uuid,
	"capture_id" uuid,
	"operation" text,
	"responses" integer NOT NULL,
	"items" integer DEFAULT 0 NOT NULL,
	"failures" integer NOT NULL,
	"first_failure" text,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "capture_operations_pkey" PRIMARY KEY("user_id","capture_id","operation")
);
--> statement-breakpoint
CREATE TABLE "tide"."captures" (
	"user_id" uuid,
	"id" uuid,
	"device_id" uuid NOT NULL,
	"batch_id" text NOT NULL,
	"extension" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"kept" integer NOT NULL,
	"dropped" integer NOT NULL,
	"refused" integer NOT NULL,
	"quarantined" integer DEFAULT 0 NOT NULL,
	"bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"status" text NOT NULL,
	"parsed_at" timestamp with time zone,
	"parser_version" integer,
	"error" text,
	"attributed" boolean NOT NULL,
	"account_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"captured_from" timestamp with time zone,
	"captured_to" timestamp with time zone,
	"flags" text[] DEFAULT '{}'::text[] NOT NULL,
	CONSTRAINT "captures_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."parse_failures" (
	"user_id" uuid,
	"capture_id" uuid,
	"operation" text,
	"parser_version" integer NOT NULL,
	"count" integer NOT NULL,
	"samples" jsonb NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "parse_failures_pkey" PRIMARY KEY("user_id","capture_id","operation")
);
--> statement-breakpoint
CREATE TABLE "tide"."rebuilds" (
	"user_id" uuid,
	"id" uuid,
	"dry_run" boolean NOT NULL,
	"status" text NOT NULL,
	"selection" jsonb NOT NULL,
	"capture_ids" text[] NOT NULL,
	"done" integer NOT NULL,
	"failed" integer NOT NULL,
	"parser_version" integer NOT NULL,
	"report" jsonb,
	"error" text,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "rebuilds_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."unknown_operations" (
	"user_id" uuid,
	"capture_id" uuid,
	"record" integer,
	"operation" text NOT NULL,
	"method" text NOT NULL,
	"status" integer NOT NULL,
	"bytes" integer,
	"query_id" text,
	"variable_keys" text[] NOT NULL,
	"page_path" text NOT NULL,
	"page_kind" text,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "unknown_operations_pkey" PRIMARY KEY("user_id","capture_id","record")
);
--> statement-breakpoint
CREATE TABLE "tide"."cycles" (
	"user_id" uuid,
	"id" uuid,
	"trigger" text NOT NULL,
	"client" text NOT NULL,
	"device_id" uuid,
	"status" text NOT NULL,
	"since" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"summary" text,
	"counts" jsonb,
	CONSTRAINT "cycles_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."device_pairings" (
	"user_id" uuid,
	"id" uuid,
	"code_hash" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"scopes" text[] NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"device_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "device_pairings_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."devices" (
	"user_id" uuid,
	"id" uuid,
	"name" text NOT NULL,
	"scopes" text[] NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "devices_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."interactions" (
	"user_id" uuid,
	"account_id" uuid,
	"x_user_id" text,
	"kind" text,
	"x_post_id" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "interactions_pkey" PRIMARY KEY("user_id","account_id","x_user_id","kind","x_post_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."x_notifications" (
	"user_id" uuid,
	"account_id" uuid,
	"x_notification_id" text,
	"kind" text NOT NULL,
	"icon" text NOT NULL,
	"message" text NOT NULL,
	"url" text,
	"at" timestamp with time zone NOT NULL,
	"actor_ids" text[] NOT NULL,
	"post_ids" text[] NOT NULL,
	"seen_at" timestamp with time zone DEFAULT 'epoch' NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "x_notifications_pkey" PRIMARY KEY("user_id","account_id","x_notification_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."experiments" (
	"user_id" uuid,
	"id" uuid,
	"account_id" uuid NOT NULL,
	"question" text NOT NULL,
	"variable" text NOT NULL,
	"arms" jsonb NOT NULL,
	"min_per_arm" integer NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"verdict" text,
	"lesson_id" uuid,
	CONSTRAINT "experiments_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."account_health_daily" (
	"user_id" uuid,
	"account_id" uuid,
	"day" text,
	"reach_median_7d" real,
	"reach_median_28d" real,
	"engagement_rate_7d" real,
	"followers_delta_7d" integer,
	"posts_7d" integer NOT NULL,
	"replies_7d" integer NOT NULL,
	"unfollows_7d" integer NOT NULL,
	"unfollows_weekly_avg_28d" real NOT NULL,
	"posts_last_3d" integer NOT NULL,
	"posts_today" integer NOT NULL,
	"last_capture_at" timestamp with time zone,
	"flags" jsonb NOT NULL,
	"explanation" text,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "account_health_daily_pkey" PRIMARY KEY("user_id","account_id","day")
);
--> statement-breakpoint
CREATE TABLE "tide"."stored_media" (
	"user_id" uuid,
	"id" uuid,
	"source" text NOT NULL,
	"x_post_id" text,
	"n" integer,
	"suggestion_id" uuid,
	"key" text NOT NULL,
	"content_type" text NOT NULL,
	"bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"source_url" text,
	"created_at" timestamp with time zone NOT NULL,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "stored_media_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."memory" (
	"user_id" uuid,
	"id" uuid,
	"scope" text NOT NULL,
	"account_id" uuid,
	"x_user_id" text,
	"post_id" text,
	"kind" text NOT NULL,
	"field" text,
	"text" text NOT NULL,
	"data" jsonb,
	"status" text NOT NULL,
	"source" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"confidence" real,
	"seen_count" integer DEFAULT 1 NOT NULL,
	"author" jsonb NOT NULL,
	"supersedes" uuid,
	"retire_proposal" jsonb,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "memory_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."memory_events" (
	"user_id" uuid,
	"id" uuid,
	"memory_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"by" jsonb NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "memory_events_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."notification_log" (
	"user_id" uuid,
	"key" text,
	"kind" text NOT NULL,
	"account_id" uuid,
	"day" text NOT NULL,
	"chat_id" text NOT NULL,
	"message_id" text,
	"sent_at" timestamp with time zone NOT NULL,
	CONSTRAINT "notification_log_pkey" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
CREATE TABLE "tide"."people" (
	"user_id" uuid,
	"x_user_id" text,
	"handle" text NOT NULL,
	"profile" jsonb NOT NULL,
	"about" jsonb,
	"first_seen_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "people_pkey" PRIMARY KEY("user_id","x_user_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."people_snapshots" (
	"user_id" uuid,
	"x_user_id" text,
	"captured_at" timestamp with time zone,
	"handle" text NOT NULL,
	"name" text NOT NULL,
	"bio" text,
	"followers" integer NOT NULL,
	"following" integer NOT NULL,
	"posts" integer NOT NULL,
	CONSTRAINT "people_snapshots_pkey" PRIMARY KEY("user_id","x_user_id","captured_at")
);
--> statement-breakpoint
CREATE TABLE "tide"."people_stats" (
	"user_id" uuid,
	"account_id" uuid,
	"x_user_id" text,
	"their_replies_30d" integer DEFAULT 0 NOT NULL,
	"your_replies_30d" integer DEFAULT 0 NOT NULL,
	"their_mentions_30d" integer DEFAULT 0 NOT NULL,
	"their_likes_30d" integer DEFAULT 0 NOT NULL,
	"your_quotes_30d" integer DEFAULT 0 NOT NULL,
	"last_from_them_at" timestamp with time zone,
	"last_from_you_at" timestamp with time zone,
	"waiting_since" timestamp with time zone,
	"waiting_post_id" text,
	"done_at" timestamp with time zone,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "people_stats_pkey" PRIMARY KEY("user_id","account_id","x_user_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."recommendations" (
	"user_id" uuid,
	"account_id" uuid,
	"capture_id" uuid,
	"x_user_id" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "recommendations_pkey" PRIMARY KEY("user_id","capture_id","account_id","x_user_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."relationship_changes" (
	"user_id" uuid,
	"account_id" uuid,
	"x_user_id" text,
	"change" text,
	"at" timestamp with time zone,
	CONSTRAINT "relationship_changes_pkey" PRIMARY KEY("user_id","account_id","x_user_id","at","change")
);
--> statement-breakpoint
CREATE TABLE "tide"."relationship_history" (
	"user_id" uuid,
	"account_id" uuid,
	"x_user_id" text,
	"at" timestamp with time zone,
	"following" boolean NOT NULL,
	"followed_by" boolean NOT NULL,
	CONSTRAINT "relationship_history_pkey" PRIMARY KEY("user_id","account_id","x_user_id","at")
);
--> statement-breakpoint
CREATE TABLE "tide"."relationships" (
	"user_id" uuid,
	"account_id" uuid,
	"x_user_id" text,
	"following" boolean NOT NULL,
	"followed_by" boolean NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "relationships_pkey" PRIMARY KEY("user_id","account_id","x_user_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."reminders" (
	"user_id" uuid,
	"id" uuid,
	"suggestion_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reminders_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."post_metrics" (
	"user_id" uuid,
	"x_post_id" text,
	"captured_at" timestamp with time zone,
	"views" integer,
	"likes" integer NOT NULL,
	"replies" integer NOT NULL,
	"reposts" integer NOT NULL,
	"quotes" integer NOT NULL,
	"bookmarks" integer NOT NULL,
	CONSTRAINT "post_metrics_pkey" PRIMARY KEY("user_id","x_post_id","captured_at")
);
--> statement-breakpoint
CREATE TABLE "tide"."post_states" (
	"user_id" uuid,
	"account_id" uuid,
	"x_post_id" text,
	"liked" boolean NOT NULL,
	"bookmarked" boolean NOT NULL,
	"reposted" boolean NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "post_states_pkey" PRIMARY KEY("user_id","account_id","x_post_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."posts" (
	"user_id" uuid,
	"x_post_id" text,
	"author_x_user_id" text NOT NULL,
	"post" jsonb NOT NULL,
	"text" text NOT NULL,
	"search" tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED,
	"created_at" timestamp with time zone NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"parser_version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "posts_pkey" PRIMARY KEY("user_id","x_post_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."sightings" (
	"user_id" uuid,
	"account_id" uuid NOT NULL,
	"capture_id" uuid,
	"record" integer,
	"x_post_id" text,
	"surface" text NOT NULL,
	"position" integer NOT NULL,
	"promoted" boolean NOT NULL,
	"social_context" text,
	"served_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sightings_pkey" PRIMARY KEY("user_id","capture_id","record","x_post_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."settings" (
	"user_id" uuid PRIMARY KEY,
	"time_zone" text NOT NULL,
	"quiet_from" text,
	"quiet_to" text,
	"notifications" jsonb,
	"capture_retention_days" integer,
	"agent" jsonb,
	"models" jsonb,
	"spend" jsonb
);
--> statement-breakpoint
CREATE TABLE "tide"."suggestion_events" (
	"user_id" uuid,
	"id" uuid,
	"suggestion_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"by" jsonb NOT NULL,
	"kind" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "suggestion_events_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."suggestions" (
	"user_id" uuid,
	"id" uuid,
	"account_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"draft" jsonb NOT NULL,
	"your_draft" jsonb,
	"why" text,
	"priority" text NOT NULL,
	"target_post_id" text,
	"target_author_id" text,
	"suggested_at" timestamp with time zone,
	"scheduled_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"posted_post_id" text,
	"posted_at" timestamp with time zone,
	"match" jsonb,
	"outcome" jsonb,
	"origin" jsonb NOT NULL,
	"last_note" text,
	"cycle_id" uuid,
	"conversation_id" uuid,
	"tags" jsonb,
	"links" jsonb,
	"experiment_id" uuid,
	"arm" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "suggestions_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."post_tags" (
	"user_id" uuid,
	"x_post_id" text,
	"hook" text NOT NULL,
	"format" text NOT NULL,
	"topics" jsonb NOT NULL,
	"length" text NOT NULL,
	"by" jsonb NOT NULL,
	"tagger_version" integer NOT NULL,
	"tagged_at" timestamp with time zone NOT NULL,
	CONSTRAINT "post_tags_pkey" PRIMARY KEY("user_id","x_post_id")
);
--> statement-breakpoint
CREATE TABLE "tide"."telegram_actions" (
	"user_id" uuid,
	"id" text,
	"action" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "telegram_actions_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "tide"."telegram_link_codes" (
	"code_hash" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tide"."telegram_links" (
	"user_id" uuid PRIMARY KEY,
	"chat_id" text NOT NULL CONSTRAINT "telegram_links_chat_unique" UNIQUE,
	"telegram_user_id" text NOT NULL,
	"name" text,
	"linked_at" timestamp with time zone NOT NULL,
	"conversation_id" uuid
);
--> statement-breakpoint
CREATE TABLE "tide"."trends" (
	"user_id" uuid,
	"account_id" uuid,
	"capture_id" uuid,
	"name" text,
	"context" text,
	"promoted" boolean NOT NULL,
	"position" integer NOT NULL,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "trends_pkey" PRIMARY KEY("user_id","capture_id","account_id","name")
);
--> statement-breakpoint
CREATE TABLE "tide"."users" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tide"."reply_windows" (
	"user_id" uuid,
	"account_id" uuid,
	"post_id" text,
	"author_id" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	"decision" text,
	"reason" text,
	"suggestion_id" uuid,
	"pinged_at" timestamp with time zone,
	CONSTRAINT "reply_windows_pkey" PRIMARY KEY("user_id","account_id","post_id")
);
--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "native" text;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_user_handle_active_idx" ON "tide"."accounts" ("user_id",lower("handle")) WHERE "archived_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_user_x_user_id_active_idx" ON "tide"."accounts" ("user_id","x_user_id") WHERE "archived_at" is null and "x_user_id" is not null;--> statement-breakpoint
CREATE INDEX "actions_user_account_at_idx" ON "tide"."actions" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "browsing_sessions_user_account_started_idx" ON "tide"."browsing_sessions" ("user_id","account_id","started_at");--> statement-breakpoint
CREATE INDEX "clicks_user_account_at_idx" ON "tide"."clicks" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "searches_user_account_at_idx" ON "tide"."searches" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "views_user_account_at_idx" ON "tide"."views" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "views_user_post_idx" ON "tide"."views" ("user_id","x_post_id");--> statement-breakpoint
CREATE INDEX "post_analytics_user_post_idx" ON "tide"."post_analytics" ("user_id","x_post_id");--> statement-breakpoint
CREATE INDEX "conversation_messages_user_conversation_created_idx" ON "tide"."conversation_messages" ("user_id","conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "conversations_user_updated_idx" ON "tide"."conversations" ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "captures_user_batch_idx" ON "tide"."captures" ("user_id","batch_id");--> statement-breakpoint
CREATE INDEX "captures_user_received_idx" ON "tide"."captures" ("user_id","received_at");--> statement-breakpoint
CREATE INDEX "rebuilds_user_started_idx" ON "tide"."rebuilds" ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "unknown_operations_user_operation_idx" ON "tide"."unknown_operations" ("user_id","operation");--> statement-breakpoint
CREATE INDEX "unknown_operations_user_seen_idx" ON "tide"."unknown_operations" ("user_id","seen_at");--> statement-breakpoint
CREATE INDEX "cycles_user_started_idx" ON "tide"."cycles" ("user_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cycles_user_running_idx" ON "tide"."cycles" ("user_id") WHERE "status" = 'running';--> statement-breakpoint
CREATE INDEX "interactions_user_account_at_idx" ON "tide"."interactions" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "x_notifications_user_account_at_idx" ON "tide"."x_notifications" ("user_id","account_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "experiments_user_account_running_idx" ON "tide"."experiments" ("user_id","account_id") WHERE "status" = 'running';--> statement-breakpoint
CREATE UNIQUE INDEX "stored_media_user_post_n_idx" ON "tide"."stored_media" ("user_id","x_post_id","n");--> statement-breakpoint
CREATE INDEX "stored_media_user_suggestion_idx" ON "tide"."stored_media" ("user_id","suggestion_id");--> statement-breakpoint
CREATE INDEX "memory_user_scope_account_status_idx" ON "tide"."memory" ("user_id","scope","account_id","status");--> statement-breakpoint
CREATE INDEX "memory_user_person_idx" ON "tide"."memory" ("user_id","x_user_id") WHERE "scope" = 'person';--> statement-breakpoint
CREATE INDEX "memory_user_post_idx" ON "tide"."memory" ("user_id","post_id") WHERE "scope" = 'post';--> statement-breakpoint
CREATE UNIQUE INDEX "memory_user_brief_active_idx" ON "tide"."memory" ("user_id","account_id","field") WHERE "kind" = 'brief' and "status" = 'active';--> statement-breakpoint
CREATE INDEX "memory_expires_idx" ON "tide"."memory" ("expires_at");--> statement-breakpoint
CREATE INDEX "memory_status_updated_idx" ON "tide"."memory" ("status","updated_at");--> statement-breakpoint
CREATE INDEX "memory_events_user_memory_idx" ON "tide"."memory_events" ("user_id","memory_id","at");--> statement-breakpoint
CREATE INDEX "memory_events_user_at_idx" ON "tide"."memory_events" ("user_id","at");--> statement-breakpoint
CREATE INDEX "notification_log_user_day_idx" ON "tide"."notification_log" ("user_id","day");--> statement-breakpoint
CREATE INDEX "people_user_handle_idx" ON "tide"."people" ("user_id",lower("handle"));--> statement-breakpoint
CREATE INDEX "people_stats_user_account_waiting_idx" ON "tide"."people_stats" ("user_id","account_id","waiting_since") WHERE "waiting_since" is not null;--> statement-breakpoint
CREATE INDEX "people_stats_user_person_idx" ON "tide"."people_stats" ("user_id","x_user_id");--> statement-breakpoint
CREATE INDEX "relationship_changes_user_account_at_idx" ON "tide"."relationship_changes" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "relationship_history_user_person_idx" ON "tide"."relationship_history" ("user_id","x_user_id");--> statement-breakpoint
CREATE INDEX "reminders_user_suggestion_idx" ON "tide"."reminders" ("user_id","suggestion_id");--> statement-breakpoint
CREATE INDEX "reminders_status_at_idx" ON "tide"."reminders" ("status","at");--> statement-breakpoint
CREATE INDEX "post_metrics_user_captured_idx" ON "tide"."post_metrics" ("user_id","captured_at");--> statement-breakpoint
CREATE INDEX "posts_user_author_created_idx" ON "tide"."posts" ("user_id","author_x_user_id","created_at");--> statement-breakpoint
CREATE INDEX "posts_user_created_idx" ON "tide"."posts" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "posts_search_idx" ON "tide"."posts" USING gin ("search");--> statement-breakpoint
CREATE INDEX "posts_user_conversation_idx" ON "tide"."posts" ("user_id",("post"->>'conversationId'));--> statement-breakpoint
CREATE INDEX "posts_user_reply_to_idx" ON "tide"."posts" ("user_id",("post"->'replyTo'->>'userId'));--> statement-breakpoint
CREATE INDEX "posts_mentions_idx" ON "tide"."posts" USING gin (("post"->'entities'->'mentions'));--> statement-breakpoint
CREATE INDEX "sightings_user_account_served_idx" ON "tide"."sightings" ("user_id","account_id","served_at");--> statement-breakpoint
CREATE INDEX "sightings_user_post_idx" ON "tide"."sightings" ("user_id","x_post_id");--> statement-breakpoint
CREATE INDEX "suggestion_events_user_at_idx" ON "tide"."suggestion_events" ("user_id","at");--> statement-breakpoint
CREATE INDEX "suggestion_events_user_suggestion_idx" ON "tide"."suggestion_events" ("user_id","suggestion_id","at");--> statement-breakpoint
CREATE INDEX "suggestions_user_account_status_priority_idx" ON "tide"."suggestions" ("user_id","account_id","status","priority");--> statement-breakpoint
CREATE INDEX "suggestions_user_account_created_idx" ON "tide"."suggestions" ("user_id","account_id","created_at");--> statement-breakpoint
CREATE INDEX "suggestions_user_target_idx" ON "tide"."suggestions" ("user_id","target_post_id");--> statement-breakpoint
CREATE INDEX "suggestions_user_posted_idx" ON "tide"."suggestions" ("user_id","posted_post_id");--> statement-breakpoint
CREATE INDEX "suggestions_status_expires_idx" ON "tide"."suggestions" ("status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "suggestions_user_account_open_target_idx" ON "tide"."suggestions" ("user_id","account_id","target_post_id") WHERE "status" in ('proposed', 'kept', 'scheduled') and "kind" in ('reply', 'mentionReply', 'quote');--> statement-breakpoint
CREATE INDEX "suggestions_user_cycle_idx" ON "tide"."suggestions" ("user_id","cycle_id");--> statement-breakpoint
CREATE INDEX "suggestions_user_experiment_idx" ON "tide"."suggestions" ("user_id","experiment_id");--> statement-breakpoint
CREATE INDEX "telegram_actions_expires_idx" ON "tide"."telegram_actions" ("expires_at");--> statement-breakpoint
CREATE INDEX "telegram_link_codes_user_idx" ON "tide"."telegram_link_codes" ("user_id");--> statement-breakpoint
CREATE INDEX "trends_user_account_at_idx" ON "tide"."trends" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "reply_windows_user_pinged_idx" ON "tide"."reply_windows" ("user_id","pinged_at");--> statement-breakpoint
ALTER TABLE "tide"."accounts" ADD CONSTRAINT "accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."actions" ADD CONSTRAINT "actions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."actions" ADD CONSTRAINT "actions_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."browsing_sessions" ADD CONSTRAINT "browsing_sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."browsing_sessions" ADD CONSTRAINT "browsing_sessions_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."clicks" ADD CONSTRAINT "clicks_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."clicks" ADD CONSTRAINT "clicks_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."searches" ADD CONSTRAINT "searches_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."searches" ADD CONSTRAINT "searches_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."video_watches" ADD CONSTRAINT "video_watches_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."video_watches" ADD CONSTRAINT "video_watches_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."views" ADD CONSTRAINT "views_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."views" ADD CONSTRAINT "views_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."model_spend" ADD CONSTRAINT "model_spend_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."account_daily" ADD CONSTRAINT "account_daily_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."account_daily" ADD CONSTRAINT "account_daily_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."audience_breakdown" ADD CONSTRAINT "audience_breakdown_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."audience_breakdown" ADD CONSTRAINT "audience_breakdown_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."audience_hourly" ADD CONSTRAINT "audience_hourly_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."audience_hourly" ADD CONSTRAINT "audience_hourly_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_analytics" ADD CONSTRAINT "post_analytics_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_analytics" ADD CONSTRAINT "post_analytics_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."video_daily" ADD CONSTRAINT "video_daily_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."video_daily" ADD CONSTRAINT "video_daily_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."conversation_messages" ADD CONSTRAINT "conversation_messages_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."conversation_messages" ADD CONSTRAINT "conversation_messages_zLRixrHMd8gH_fkey" FOREIGN KEY ("user_id","conversation_id") REFERENCES "tide"."conversations"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."conversations" ADD CONSTRAINT "conversations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."conversations" ADD CONSTRAINT "conversations_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."audit_events" ADD CONSTRAINT "audit_events_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."morning_briefs" ADD CONSTRAINT "morning_briefs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."capture_operations" ADD CONSTRAINT "capture_operations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."capture_operations" ADD CONSTRAINT "capture_operations_user_id_capture_id_captures_user_id_id_fkey" FOREIGN KEY ("user_id","capture_id") REFERENCES "tide"."captures"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."captures" ADD CONSTRAINT "captures_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."parse_failures" ADD CONSTRAINT "parse_failures_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."parse_failures" ADD CONSTRAINT "parse_failures_user_id_capture_id_captures_user_id_id_fkey" FOREIGN KEY ("user_id","capture_id") REFERENCES "tide"."captures"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."rebuilds" ADD CONSTRAINT "rebuilds_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."unknown_operations" ADD CONSTRAINT "unknown_operations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."unknown_operations" ADD CONSTRAINT "unknown_operations_user_id_capture_id_captures_user_id_id_fkey" FOREIGN KEY ("user_id","capture_id") REFERENCES "tide"."captures"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."cycles" ADD CONSTRAINT "cycles_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."device_pairings" ADD CONSTRAINT "device_pairings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."device_pairings" ADD CONSTRAINT "device_pairings_user_id_device_id_devices_user_id_id_fkey" FOREIGN KEY ("user_id","device_id") REFERENCES "tide"."devices"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."devices" ADD CONSTRAINT "devices_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."interactions" ADD CONSTRAINT "interactions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."interactions" ADD CONSTRAINT "interactions_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."x_notifications" ADD CONSTRAINT "x_notifications_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."x_notifications" ADD CONSTRAINT "x_notifications_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."experiments" ADD CONSTRAINT "experiments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."experiments" ADD CONSTRAINT "experiments_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."experiments" ADD CONSTRAINT "experiments_user_id_lesson_id_memory_user_id_id_fkey" FOREIGN KEY ("user_id","lesson_id") REFERENCES "tide"."memory"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."account_health_daily" ADD CONSTRAINT "account_health_daily_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."account_health_daily" ADD CONSTRAINT "account_health_daily_zwmBjUAVsFpL_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."stored_media" ADD CONSTRAINT "stored_media_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."memory" ADD CONSTRAINT "memory_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."memory" ADD CONSTRAINT "memory_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."memory" ADD CONSTRAINT "memory_user_id_supersedes_memory_user_id_id_fkey" FOREIGN KEY ("user_id","supersedes") REFERENCES "tide"."memory"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."memory_events" ADD CONSTRAINT "memory_events_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."memory_events" ADD CONSTRAINT "memory_events_user_id_memory_id_memory_user_id_id_fkey" FOREIGN KEY ("user_id","memory_id") REFERENCES "tide"."memory"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."notification_log" ADD CONSTRAINT "notification_log_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."notification_log" ADD CONSTRAINT "notification_log_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."people" ADD CONSTRAINT "people_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."people_snapshots" ADD CONSTRAINT "people_snapshots_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."people_snapshots" ADD CONSTRAINT "people_snapshots_qnchXTjga27J_fkey" FOREIGN KEY ("user_id","x_user_id") REFERENCES "tide"."people"("user_id","x_user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."people_stats" ADD CONSTRAINT "people_stats_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."people_stats" ADD CONSTRAINT "people_stats_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."people_stats" ADD CONSTRAINT "people_stats_user_id_x_user_id_people_user_id_x_user_id_fkey" FOREIGN KEY ("user_id","x_user_id") REFERENCES "tide"."people"("user_id","x_user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."recommendations" ADD CONSTRAINT "recommendations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."recommendations" ADD CONSTRAINT "recommendations_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationship_changes" ADD CONSTRAINT "relationship_changes_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationship_changes" ADD CONSTRAINT "relationship_changes_FonqbJt4IgFJ_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationship_history" ADD CONSTRAINT "relationship_history_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationship_history" ADD CONSTRAINT "relationship_history_ahAs7cvQV2pW_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationships" ADD CONSTRAINT "relationships_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationships" ADD CONSTRAINT "relationships_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."relationships" ADD CONSTRAINT "relationships_user_id_x_user_id_people_user_id_x_user_id_fkey" FOREIGN KEY ("user_id","x_user_id") REFERENCES "tide"."people"("user_id","x_user_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reminders" ADD CONSTRAINT "reminders_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reminders" ADD CONSTRAINT "reminders_user_id_suggestion_id_suggestions_user_id_id_fkey" FOREIGN KEY ("user_id","suggestion_id") REFERENCES "tide"."suggestions"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reminders" ADD CONSTRAINT "reminders_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_metrics" ADD CONSTRAINT "post_metrics_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_metrics" ADD CONSTRAINT "post_metrics_user_id_x_post_id_posts_user_id_x_post_id_fkey" FOREIGN KEY ("user_id","x_post_id") REFERENCES "tide"."posts"("user_id","x_post_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_states" ADD CONSTRAINT "post_states_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_states" ADD CONSTRAINT "post_states_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_states" ADD CONSTRAINT "post_states_user_id_x_post_id_posts_user_id_x_post_id_fkey" FOREIGN KEY ("user_id","x_post_id") REFERENCES "tide"."posts"("user_id","x_post_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."posts" ADD CONSTRAINT "posts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."sightings" ADD CONSTRAINT "sightings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."sightings" ADD CONSTRAINT "sightings_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."sightings" ADD CONSTRAINT "sightings_user_id_x_post_id_posts_user_id_x_post_id_fkey" FOREIGN KEY ("user_id","x_post_id") REFERENCES "tide"."posts"("user_id","x_post_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."settings" ADD CONSTRAINT "settings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."suggestion_events" ADD CONSTRAINT "suggestion_events_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."suggestion_events" ADD CONSTRAINT "suggestion_events_LdE5kSkYVOwP_fkey" FOREIGN KEY ("user_id","suggestion_id") REFERENCES "tide"."suggestions"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."suggestions" ADD CONSTRAINT "suggestions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."suggestions" ADD CONSTRAINT "suggestions_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."suggestions" ADD CONSTRAINT "suggestions_user_id_cycle_id_cycles_user_id_id_fkey" FOREIGN KEY ("user_id","cycle_id") REFERENCES "tide"."cycles"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."suggestions" ADD CONSTRAINT "suggestions_ae3ynfHnN4He_fkey" FOREIGN KEY ("user_id","conversation_id") REFERENCES "tide"."conversations"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."suggestions" ADD CONSTRAINT "suggestions_user_id_experiment_id_experiments_user_id_id_fkey" FOREIGN KEY ("user_id","experiment_id") REFERENCES "tide"."experiments"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."post_tags" ADD CONSTRAINT "post_tags_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."post_tags" ADD CONSTRAINT "post_tags_user_id_x_post_id_posts_user_id_x_post_id_fkey" FOREIGN KEY ("user_id","x_post_id") REFERENCES "tide"."posts"("user_id","x_post_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_actions" ADD CONSTRAINT "telegram_actions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_link_codes" ADD CONSTRAINT "telegram_link_codes_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_links" ADD CONSTRAINT "telegram_links_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_links" ADD CONSTRAINT "telegram_links_oy1uMA833RhU_fkey" FOREIGN KEY ("user_id","conversation_id") REFERENCES "tide"."conversations"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."trends" ADD CONSTRAINT "trends_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."trends" ADD CONSTRAINT "trends_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_post_id_posts_user_id_x_post_id_fkey" FOREIGN KEY ("user_id","post_id") REFERENCES "tide"."posts"("user_id","x_post_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_suggestion_id_suggestions_user_id_id_fkey" FOREIGN KEY ("user_id","suggestion_id") REFERENCES "tide"."suggestions"("user_id","id");
--> statement-breakpoint
GRANT USAGE ON SCHEMA tide TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tide TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA tide TO envoyos_runtime;
