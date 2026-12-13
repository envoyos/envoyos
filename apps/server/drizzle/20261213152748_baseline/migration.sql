CREATE SCHEMA "tide";
--> statement-breakpoint
CREATE SCHEMA "core";
--> statement-breakpoint
CREATE SCHEMA "search";
--> statement-breakpoint
CREATE SCHEMA "events";
--> statement-breakpoint
CREATE SCHEMA "integrations";
--> statement-breakpoint
CREATE SCHEMA "webhooks";
--> statement-breakpoint
CREATE SCHEMA "notifications";
--> statement-breakpoint
CREATE SCHEMA "knowledge";
--> statement-breakpoint
CREATE SCHEMA "ai";
--> statement-breakpoint
CREATE SCHEMA "library";
--> statement-breakpoint
CREATE SCHEMA "agents";
--> statement-breakpoint
CREATE SCHEMA "recovery";
--> statement-breakpoint
CREATE SCHEMA "telemetry";
--> statement-breakpoint
CREATE SCHEMA "mcp";
--> statement-breakpoint
CREATE SCHEMA "workflows";
--> statement-breakpoint
CREATE SCHEMA "storage";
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
CREATE TABLE "tide"."telegram_threads" (
	"user_id" uuid PRIMARY KEY,
	"link" uuid NOT NULL,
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
CREATE TABLE "core"."idempotency" (
	"principal" text,
	"application" text,
	"operation" text,
	"key_digest" text,
	"request_digest" text NOT NULL,
	"result_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_pkey" PRIMARY KEY("principal","application","operation","key_digest")
);
--> statement-breakpoint
CREATE TABLE "core"."workload_attempts" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"started_at" bigint NOT NULL,
	"heartbeat" bigint NOT NULL,
	"finished_at" bigint,
	"trace" text
);
--> statement-breakpoint
CREATE TABLE "core"."blocked_capabilities" (
	"app" text,
	"capability" text,
	CONSTRAINT "blocked_capabilities_pkey" PRIMARY KEY("app","capability")
);
--> statement-breakpoint
CREATE TABLE "core"."paused_schedules" (
	"app" text,
	"name" text,
	CONSTRAINT "paused_schedules_pkey" PRIMARY KEY("app","name")
);
--> statement-breakpoint
CREATE TABLE "core"."demo_items" (
	"id" uuid PRIMARY KEY,
	"grant" uuid NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."devices" (
	"id" uuid PRIMARY KEY,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"app" text NOT NULL,
	"actions" text[] NOT NULL,
	"resource" uuid,
	"code_digest" text UNIQUE,
	"poll_digest" text UNIQUE,
	"polls" integer DEFAULT 0 NOT NULL,
	"next_poll" bigint NOT NULL,
	"pair_until" bigint NOT NULL,
	"owner" text,
	"token_digest" text UNIQUE,
	"expires" bigint,
	"last_use" bigint,
	"revoked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."guests" (
	"id" text PRIMARY KEY,
	"disabled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."invitations" (
	"id" uuid PRIMARY KEY,
	"owner" text NOT NULL,
	"label" text NOT NULL,
	"app" text NOT NULL,
	"role" text NOT NULL,
	"digest" text UNIQUE,
	"guest_id" text,
	"redeem_until" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"confirmed" boolean DEFAULT false NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."passkey_challenges" (
	"challenge" text PRIMARY KEY,
	"mode" text NOT NULL,
	"subject" uuid,
	"proof" text,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."passkeys" (
	"id" text PRIMARY KEY,
	"subject" uuid NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."owner" (
	"singleton" boolean PRIMARY KEY DEFAULT true,
	"id" uuid NOT NULL UNIQUE,
	"bootstrap" text,
	"expires_at" bigint,
	CONSTRAINT "single_owner" CHECK ("singleton")
);
--> statement-breakpoint
CREATE TABLE "core"."recovery_codes" (
	"digest" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "core"."identity_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"decision" text NOT NULL,
	"at" bigint NOT NULL,
	"trace" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."session_families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"subject" uuid NOT NULL,
	"kind" text NOT NULL,
	"verified" bigint NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."authorization_codes" (
	"state" text PRIMARY KEY,
	"app" text NOT NULL,
	"seed" text NOT NULL,
	"callback" text NOT NULL,
	"challenge" text NOT NULL,
	"code" text,
	"family" uuid,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."app_sessions" (
	"digest" text PRIMARY KEY,
	"family" uuid NOT NULL,
	"host" text NOT NULL,
	"app" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."credentials" (
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"service" text NOT NULL,
	"purpose" text NOT NULL,
	"version" text NOT NULL,
	"suspended" boolean DEFAULT false NOT NULL,
	"ciphertext" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."share_sessions" (
	"digest" text PRIMARY KEY,
	"share_id" uuid NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."share_uploads" (
	"id" uuid PRIMARY KEY,
	"share_id" uuid NOT NULL,
	"content" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."shares" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"index_public" boolean DEFAULT false NOT NULL,
	"resource_type" text DEFAULT 'text' NOT NULL,
	"max_bytes" bigint DEFAULT 1073741824 NOT NULL,
	"max_files" integer DEFAULT 10 NOT NULL,
	"resource_id" uuid NOT NULL,
	"version" text NOT NULL,
	"audience" text NOT NULL,
	"guest_id" text,
	"actions" text[] NOT NULL,
	"token_digest" text,
	"password_hash" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"retry_at" bigint DEFAULT 0 NOT NULL,
	"limit" integer,
	"uses" integer DEFAULT 0 NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint
);
--> statement-breakpoint
CREATE TABLE "core"."setting_overrides" (
	"owner" uuid,
	"key" text,
	"scope" text,
	"target" text,
	"version" integer NOT NULL,
	"revision" bigint NOT NULL,
	"value" jsonb NOT NULL,
	CONSTRAINT "setting_overrides_pkey" PRIMARY KEY("owner","key","scope","target")
);
--> statement-breakpoint
CREATE TABLE "core"."setting_revisions" (
	"owner" uuid,
	"key" text,
	"revision" bigint NOT NULL,
	CONSTRAINT "setting_revisions_pkey" PRIMARY KEY("owner","key")
);
--> statement-breakpoint
CREATE TABLE "search"."documents" (
	"app" text,
	"kind" text,
	"id" text,
	"owner" text NOT NULL,
	"revision" bigint NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"digest" text NOT NULL,
	"deleted" boolean NOT NULL,
	"delivered_to" text,
	"indexed_at" bigint NOT NULL,
	CONSTRAINT "documents_pkey" PRIMARY KEY("app","kind","id")
);
--> statement-breakpoint
CREATE TABLE "search"."embeddings" (
	"app" text,
	"kind" text,
	"id" text,
	"model" text,
	"dimension" integer NOT NULL,
	"digest" text NOT NULL,
	"embedding" vector NOT NULL,
	CONSTRAINT "embeddings_pkey" PRIMARY KEY("model","app","kind","id")
);
--> statement-breakpoint
CREATE TABLE "search"."rebuilds" (
	"model" text PRIMARY KEY,
	"registry" text NOT NULL,
	"provider" integer NOT NULL,
	"cursor" text,
	"phase" text NOT NULL,
	"processed" integer NOT NULL,
	"failed" integer NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search"."state" (
	"id" integer PRIMARY KEY,
	"active" text NOT NULL,
	"generation" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."attempts" (
	"event" uuid,
	"subscriber" text,
	"generation" integer,
	"started" bigint NOT NULL,
	"outcome" text NOT NULL,
	"error" text,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("event","subscriber","generation")
);
--> statement-breakpoint
CREATE TABLE "events"."audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event" uuid,
	"subscriber" text NOT NULL,
	"actor" uuid NOT NULL,
	"reason" text NOT NULL,
	"action" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."deliveries" (
	"event" uuid,
	"subscriber" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"due" bigint NOT NULL,
	"error" text,
	CONSTRAINT "deliveries_pkey" PRIMARY KEY("event","subscriber")
);
--> statement-breakpoint
CREATE TABLE "events"."enabled_apps" (
	"id" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "events"."outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"resource" text NOT NULL,
	"resource_id" text NOT NULL,
	"name" text NOT NULL,
	"version" integer NOT NULL,
	"revision" bigint NOT NULL,
	"occurred" bigint NOT NULL,
	"trace" text NOT NULL,
	"originating_span" text DEFAULT nullif(current_setting('envoyos.originating_span', true), ''),
	"correlation" uuid NOT NULL,
	"causation" uuid,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."receipts" (
	"event" uuid,
	"subscriber" text,
	"completed" bigint NOT NULL,
	CONSTRAINT "receipts_pkey" PRIMARY KEY("event","subscriber")
);
--> statement-breakpoint
CREATE TABLE "events"."revisions" (
	"app" text,
	"resource" text,
	"resource_id" text,
	"revision" bigint NOT NULL,
	CONSTRAINT "revisions_pkey" PRIMARY KEY("app","resource","resource_id")
);
--> statement-breakpoint
CREATE TABLE "events"."subscribers" (
	"id" text PRIMARY KEY,
	"mode" text DEFAULT 'active' NOT NULL,
	"capacity" integer NOT NULL,
	"retries" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."authorizations" (
	"state" text PRIMARY KEY,
	"owner" uuid NOT NULL,
	"session" text NOT NULL,
	"callback" text NOT NULL,
	"label" text NOT NULL,
	"reconnect" uuid,
	"revision" integer,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."bindings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"slot" text NOT NULL,
	"environment" text NOT NULL,
	"connection" uuid NOT NULL,
	"connection_revision" integer NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"provider" text NOT NULL,
	"origin" text NOT NULL,
	"subject" text NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"credential" uuid NOT NULL,
	"scopes" text[] NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"expires" bigint,
	"last_used" bigint,
	"checked" bigint,
	"health" text DEFAULT 'healthy' NOT NULL,
	"revocation" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"cooldown" bigint
);
--> statement-breakpoint
CREATE TABLE "integrations"."executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"binding" uuid NOT NULL,
	"revision" integer NOT NULL,
	"connection" uuid NOT NULL,
	"target" text NOT NULL,
	"operation" text NOT NULL,
	"key" text NOT NULL,
	"digest" text NOT NULL,
	"state" text NOT NULL,
	"source" text NOT NULL,
	"started" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"trace" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reason" text,
	"approvedBy" uuid
);
--> statement-breakpoint
CREATE TABLE "integrations"."grants" (
	"binding" uuid,
	"operation" text,
	"principal" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "grants_pkey" PRIMARY KEY("binding","operation","principal")
);
--> statement-breakpoint
CREATE TABLE "integrations"."syncs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"binding" uuid NOT NULL,
	"revision" integer NOT NULL,
	"operation" text NOT NULL,
	"input" uuid NOT NULL,
	"cursor" uuid,
	"result" uuid,
	"interval" integer NOT NULL,
	"due" bigint NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"pages" integer DEFAULT 0 NOT NULL,
	"state" text NOT NULL,
	"last_success" bigint,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "integrations"."targets" (
	"connection" uuid,
	"revision" integer NOT NULL,
	"kind" text,
	"target" text,
	"label" text NOT NULL,
	CONSTRAINT "targets_pkey" PRIMARY KEY("connection","kind","target")
);
--> statement-breakpoint
CREATE TABLE "webhooks"."attempts" (
	"delivery" uuid,
	"generation" integer,
	"version" integer NOT NULL,
	"started" bigint NOT NULL,
	"elapsed" bigint,
	"status" integer,
	"outcome" text NOT NULL,
	"reason" text,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("delivery","generation")
);
--> statement-breakpoint
CREATE TABLE "webhooks"."deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event" uuid NOT NULL,
	"endpoint" uuid NOT NULL,
	"body" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"created" bigint NOT NULL,
	"due" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhooks"."endpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"label" text NOT NULL,
	"provider" text,
	"connection" uuid,
	"connection_revision" integer,
	"destination" text,
	"app" text,
	"events" text[] NOT NULL,
	"credential" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"since" bigint NOT NULL,
	"rejected" integer DEFAULT 0 NOT NULL,
	"last_failure" text,
	"last_rejected" bigint
);
--> statement-breakpoint
CREATE TABLE "webhooks"."receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"endpoint" uuid NOT NULL,
	"provider" text NOT NULL,
	"connection" uuid NOT NULL,
	"delivery" text NOT NULL,
	"kind" text NOT NULL,
	"digest" text NOT NULL,
	"received" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."challenges" (
	"invitation" uuid PRIMARY KEY,
	"destination" uuid NOT NULL,
	"link" text UNIQUE,
	"code" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires" bigint NOT NULL,
	"sent" bigint,
	"verified" boolean DEFAULT false NOT NULL,
	"delivery" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"destination" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"origin" text,
	"device" text,
	"verified" bigint,
	"disabled" bigint,
	"created" bigint NOT NULL,
	"code" text,
	"expires" bigint,
	"attempts" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"occurrence" uuid NOT NULL,
	"channel" uuid NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"due" bigint NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"status" integer,
	"batch" uuid,
	"updated" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."inbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"category" text NOT NULL,
	"group_key" text NOT NULL,
	"content" jsonb NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"updated" bigint NOT NULL,
	"read" bigint
);
--> statement-breakpoint
CREATE TABLE "notifications"."occurrences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"dedupe" text NOT NULL,
	"item" uuid NOT NULL,
	"at" bigint NOT NULL,
	"content" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."preferences" (
	"owner" uuid,
	"app" text,
	"category" text,
	"rule" jsonb NOT NULL,
	CONSTRAINT "preferences_pkey" PRIMARY KEY("owner","app","category")
);
--> statement-breakpoint
CREATE TABLE "notifications"."receipts" (
	"batch" uuid PRIMARY KEY,
	"channel" uuid NOT NULL,
	"started" bigint NOT NULL,
	"finished" bigint,
	"outcome" text NOT NULL,
	"status" integer,
	"total" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_codes" (
	"owner" uuid PRIMARY KEY,
	"hash" text NOT NULL UNIQUE,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL UNIQUE,
	"chat_id" text NOT NULL UNIQUE,
	"telegram_user_id" text NOT NULL,
	"name" text,
	"linked_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge"."evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"created" bigint NOT NULL,
	"report" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge"."indexes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"created" bigint NOT NULL,
	"model" text NOT NULL,
	"active" boolean NOT NULL,
	"config" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."connections" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."limits" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"key" text NOT NULL,
	"config" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."profiles" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"revision" integer NOT NULL,
	"current" boolean NOT NULL,
	"config" jsonb NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."requests" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"key" text NOT NULL,
	"attempt" integer NOT NULL,
	"trace" text NOT NULL,
	"agent" text,
	"run" text,
	"workflow" text,
	"profile" text NOT NULL,
	"role" text,
	"revision" integer NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"mode" text NOT NULL,
	"state" text NOT NULL,
	"reason" text,
	"pricing" integer,
	"reserved" bigint NOT NULL,
	"cost" bigint,
	"estimated" integer NOT NULL,
	"input" integer,
	"cached" integer,
	"output" integer,
	"reasoning" integer,
	"tools" integer,
	"started" bigint NOT NULL,
	"first" bigint,
	"finished" bigint
);
--> statement-breakpoint
CREATE TABLE "library"."instructions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"revision" integer NOT NULL,
	"updated" bigint NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"current" boolean NOT NULL,
	"definition" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library"."memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"revision" integer NOT NULL,
	"updated" bigint NOT NULL,
	"app" text NOT NULL,
	"reference" uuid NOT NULL,
	"confirmed" boolean NOT NULL,
	"expires" bigint,
	"metadata" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents"."controls" (
	"owner" uuid PRIMARY KEY,
	"paused" boolean DEFAULT false NOT NULL,
	"epoch" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents"."definitions" (
	"id" uuid,
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"revision" integer,
	"active" boolean NOT NULL,
	"policy" jsonb NOT NULL,
	"created" bigint NOT NULL,
	"next" bigint,
	"eventAfter" bigint,
	"lastEvent" uuid,
	CONSTRAINT "definitions_pkey" PRIMARY KEY("id","revision")
);
--> statement-breakpoint
CREATE TABLE "agents"."runs" (
	"originating_span" text,
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"agent" uuid NOT NULL,
	"revision" integer NOT NULL,
	"grants" jsonb NOT NULL,
	"pins" jsonb NOT NULL,
	"epoch" integer NOT NULL,
	"parent" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"key" text NOT NULL,
	"digest" text NOT NULL,
	"status" text NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"turn" integer DEFAULT 0 NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"cost" bigint DEFAULT 0 NOT NULL,
	"budget" bigint NOT NULL,
	"state" uuid,
	"receipt" uuid,
	"reason" text,
	"due" bigint NOT NULL,
	"created" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"deadline" bigint NOT NULL,
	"expires" bigint NOT NULL,
	CONSTRAINT "runs_owner_environment_app_key_unique" UNIQUE("owner","environment","app","key")
);
--> statement-breakpoint
CREATE TABLE "agents"."steps" (
	"run" uuid,
	"generation" integer,
	"kind" text NOT NULL,
	"operation" text,
	"reference" uuid,
	"created" bigint NOT NULL,
	CONSTRAINT "steps_pkey" PRIMARY KEY("run","generation")
);
--> statement-breakpoint
CREATE TABLE "recovery"."checks" (
	"kind" text PRIMARY KEY,
	"at" bigint NOT NULL,
	"healthy" boolean NOT NULL,
	"archived" bigint,
	"oldest" bigint,
	"pending" integer,
	"free" bigint,
	"failures" integer,
	"duration" bigint,
	"database_loss" bigint,
	"object_loss" bigint,
	"point" uuid
);
--> statement-breakpoint
CREATE TABLE "recovery"."isolation" (
	"id" text PRIMARY KEY,
	"point" uuid NOT NULL,
	"phase" text NOT NULL,
	"changed" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recovery"."points" (
	"id" uuid PRIMARY KEY,
	"started" bigint NOT NULL,
	"state" text NOT NULL,
	"target" bigint,
	"verified" bigint,
	"backup" text,
	"count" integer,
	"bytes" bigint,
	"digest" text
);
--> statement-breakpoint
CREATE TABLE "telemetry"."incidents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"environment" text NOT NULL,
	"fingerprint" text NOT NULL,
	"rule" text NOT NULL,
	"app" text,
	"severity" text NOT NULL,
	"started" bigint NOT NULL,
	"detected" bigint NOT NULL,
	"acknowledged" bigint,
	"resolved" bigint,
	"silenced_until" bigint
);
--> statement-breakpoint
CREATE TABLE "telemetry"."notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"incident" uuid NOT NULL,
	"at" bigint NOT NULL,
	"body" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"name" text NOT NULL,
	"scopes" jsonb NOT NULL,
	"discovery" text NOT NULL,
	"audience" text NOT NULL,
	"digest" text NOT NULL UNIQUE,
	"created" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	"window" bigint NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."grants" (
	"client" uuid,
	"app" text NOT NULL,
	"binding" uuid,
	"revision" integer NOT NULL,
	"operation" text,
	"target" text NOT NULL,
	CONSTRAINT "grants_pkey" PRIMARY KEY("client","binding","operation")
);
--> statement-breakpoint
CREATE TABLE "mcp"."invocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"client" uuid NOT NULL,
	"operation" text NOT NULL,
	"binding" uuid,
	"state" text NOT NULL,
	"trace" text NOT NULL,
	"started" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"client" uuid NOT NULL,
	"started" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"closed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflows"."machines" (
	"id" uuid PRIMARY KEY,
	"capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"capacity" integer DEFAULT 0 NOT NULL,
	"advertised" integer DEFAULT 0 NOT NULL,
	"draining" boolean DEFAULT false NOT NULL,
	"heartbeat" bigint
);
--> statement-breakpoint
CREATE TABLE "workflows"."occurrences" (
	"schedule" uuid,
	"key" text,
	"revision" integer NOT NULL,
	"scheduled_at" bigint,
	"submitted_at" bigint NOT NULL,
	"run" uuid NOT NULL,
	CONSTRAINT "occurrences_pkey" PRIMARY KEY("schedule","key")
);
--> statement-breakpoint
CREATE TABLE "workflows"."schedules" (
	"id" uuid PRIMARY KEY,
	"owner" text NOT NULL,
	"app" text NOT NULL,
	"job" text NOT NULL,
	"input" jsonb NOT NULL,
	"rule" jsonb NOT NULL,
	"misfire" text NOT NULL,
	"catch_up_limit" integer NOT NULL,
	"allow_overlap" boolean NOT NULL,
	"next_at" bigint,
	"paused" boolean DEFAULT false NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflows"."approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"run" uuid NOT NULL,
	"generation" integer NOT NULL,
	"digest" text NOT NULL,
	"approver" text NOT NULL,
	"expires" bigint NOT NULL,
	"decision" text,
	"decided" bigint,
	CONSTRAINT "approvals_run_generation_unique" UNIQUE("run","generation")
);
--> statement-breakpoint
CREATE TABLE "workflows"."attempts" (
	"run" uuid,
	"generation" integer,
	"machine" text NOT NULL,
	"started" bigint NOT NULL,
	"finished" bigint,
	"outcome" text,
	"lease" bigint,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("run","generation")
);
--> statement-breakpoint
CREATE TABLE "workflows"."history" (
	"run" uuid,
	"sequence" integer,
	"at" bigint NOT NULL,
	"actor" text NOT NULL,
	"state" text NOT NULL,
	"detail" text NOT NULL,
	"progress" integer NOT NULL,
	CONSTRAINT "history_pkey" PRIMARY KEY("run","sequence")
);
--> statement-breakpoint
CREATE TABLE "workflows"."reports" (
	"run" uuid PRIMARY KEY,
	"resource" uuid NOT NULL,
	"published" bigint,
	"compensated" bigint
);
--> statement-breakpoint
CREATE TABLE "workflows"."runs" (
	"originating_span" text,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"job" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"principal" text NOT NULL,
	"environment" text DEFAULT 'private' NOT NULL,
	"grant" uuid,
	"binding" uuid,
	"bindingRevision" bigint,
	"target" uuid,
	"key" text NOT NULL,
	"digest" text NOT NULL,
	"input" jsonb NOT NULL,
	"parent" uuid,
	"status" text NOT NULL,
	"priority" integer DEFAULT 2 NOT NULL,
	"generation" integer DEFAULT 1 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"created" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"deadline" bigint NOT NULL,
	"due" bigint NOT NULL,
	"dispatched" text,
	"progress" integer DEFAULT 0 NOT NULL,
	"sequence" integer DEFAULT 0 NOT NULL,
	"checkpoint" jsonb,
	"output" jsonb,
	"failure" text,
	CONSTRAINT "runs_app_principal_job_key_unique" UNIQUE("app","principal","job","key")
);
--> statement-breakpoint
CREATE TABLE "core"."security_limits" (
	"bucket" text PRIMARY KEY,
	"until" bigint NOT NULL,
	"used" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storage"."events" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"created_at" bigint NOT NULL,
	"published_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."moves" (
	"id" uuid PRIMARY KEY,
	"blob_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_key" text NOT NULL,
	"destination" text NOT NULL,
	"destination_key" text NOT NULL,
	"state" text NOT NULL,
	"created_at" bigint NOT NULL,
	"retain_until" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."recovery_pins" (
	"id" uuid PRIMARY KEY,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storage"."blobs" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"location" text NOT NULL,
	"key" text NOT NULL,
	"created_at" bigint NOT NULL,
	"reclaimed_at" bigint,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."native_objects" (
	"app" text,
	"owner" text,
	"key" text,
	"bytes" bigint NOT NULL,
	"pending" boolean NOT NULL,
	CONSTRAINT "native_objects_pkey" PRIMARY KEY("app","owner","key")
);
--> statement-breakpoint
CREATE TABLE "storage"."objects" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"previous_id" uuid,
	"source_id" uuid,
	"variant" text,
	"collection_id" uuid,
	"blob_id" uuid NOT NULL,
	"root_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."quotas" (
	"app" text,
	"owner" text,
	"limit_bytes" bigint NOT NULL,
	CONSTRAINT "quotas_pkey" PRIMARY KEY("app","owner")
);
--> statement-breakpoint
CREATE TABLE "storage"."upload_parts" (
	"upload_id" uuid,
	"number" integer,
	"etag" text NOT NULL,
	"bytes" integer NOT NULL,
	CONSTRAINT "upload_parts_pkey" PRIMARY KEY("upload_id","number")
);
--> statement-breakpoint
CREATE TABLE "storage"."uploads" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"previous_id" uuid,
	"source_id" uuid,
	"variant" text,
	"collection_id" uuid,
	"object_id" uuid NOT NULL UNIQUE,
	"principal" text NOT NULL,
	"drop_id" uuid,
	"key_digest" text NOT NULL,
	"request_digest" text NOT NULL,
	"temporary" boolean NOT NULL,
	"location" text NOT NULL,
	"key" text NOT NULL,
	"provider_id" text,
	"candidate_key" text,
	"part_size" integer NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"state" text NOT NULL,
	"cleaned_at" bigint
);
--> statement-breakpoint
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
CREATE INDEX "trends_user_account_at_idx" ON "tide"."trends" ("user_id","account_id","at");--> statement-breakpoint
CREATE INDEX "reply_windows_user_pinged_idx" ON "tide"."reply_windows" ("user_id","pinged_at");--> statement-breakpoint
CREATE INDEX "workload_recent" ON "core"."workload_attempts" ("app","started_at");--> statement-breakpoint
CREATE INDEX "workload_expiry" ON "core"."workload_attempts" ("finished_at");--> statement-breakpoint
CREATE INDEX "demo_grant" ON "core"."demo_items" ("grant");--> statement-breakpoint
CREATE INDEX "devices_pair_until" ON "core"."devices" ("pair_until");--> statement-breakpoint
CREATE INDEX "invitations_recipient" ON "core"."invitations" ("guest_id","app");--> statement-breakpoint
CREATE INDEX "passkey_expiration" ON "core"."passkey_challenges" ("expires_at");--> statement-breakpoint
CREATE INDEX "passkeys_subject" ON "core"."passkeys" ("subject");--> statement-breakpoint
CREATE INDEX "session_family" ON "core"."app_sessions" ("family");--> statement-breakpoint
CREATE INDEX "share_sessions_expiry" ON "core"."share_sessions" ("expires_at");--> statement-breakpoint
CREATE INDEX "share_uploads_reference" ON "core"."share_uploads" ("share_id");--> statement-breakpoint
CREATE INDEX "search_scope" ON "search"."documents" ("owner","app","kind");--> statement-breakpoint
CREATE INDEX "search_terms" ON "search"."documents" USING gin (to_tsvector('english', "title" || ' ' || "body"));--> statement-breakpoint
CREATE INDEX "search_title" ON "search"."documents" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "delivery_due" ON "events"."deliveries" ("subscriber","state","due");--> statement-breakpoint
CREATE INDEX "event_resource" ON "events"."outbox" ("app","resource","resource_id","revision");--> statement-breakpoint
CREATE INDEX "event_page" ON "events"."outbox" ("occurred","id");--> statement-breakpoint
CREATE UNIQUE INDEX "binding_slot" ON "integrations"."bindings" ("owner","app","environment","slot");--> statement-breakpoint
CREATE INDEX "account_subject" ON "integrations"."connections" ("owner","provider","origin","subject");--> statement-breakpoint
CREATE UNIQUE INDEX "execution_key" ON "integrations"."executions" ("owner","app","key");--> statement-breakpoint
CREATE INDEX "execution_budget" ON "integrations"."executions" ("connection","updated");--> statement-breakpoint
CREATE INDEX "execution_history" ON "integrations"."executions" ("owner","started");--> statement-breakpoint
CREATE INDEX "sync_due" ON "integrations"."syncs" ("state","due");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_binding" ON "integrations"."syncs" ("binding","revision","operation");--> statement-breakpoint
CREATE UNIQUE INDEX "hook_delivery" ON "webhooks"."deliveries" ("endpoint","event");--> statement-breakpoint
CREATE INDEX "hook_due" ON "webhooks"."deliveries" ("state","due");--> statement-breakpoint
CREATE INDEX "hook_history" ON "webhooks"."deliveries" ("endpoint","created");--> statement-breakpoint
CREATE INDEX "hook_owner" ON "webhooks"."endpoints" ("owner");--> statement-breakpoint
CREATE INDEX "hook_source" ON "webhooks"."endpoints" ("connection");--> statement-breakpoint
CREATE INDEX "hook_app" ON "webhooks"."endpoints" ("app","enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "hook_receipt" ON "webhooks"."receipts" ("provider","connection","delivery");--> statement-breakpoint
CREATE INDEX "hook_received" ON "webhooks"."receipts" ("endpoint","received");--> statement-breakpoint
CREATE INDEX "channel_owner" ON "notifications"."channels" ("owner","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "channel_address" ON "notifications"."channels" ("owner","fingerprint");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_destination" ON "notifications"."deliveries" ("occurrence","channel");--> statement-breakpoint
CREATE INDEX "notification_due" ON "notifications"."deliveries" ("state","due");--> statement-breakpoint
CREATE UNIQUE INDEX "inbox_group" ON "notifications"."inbox" ("owner","app","category","group_key");--> statement-breakpoint
CREATE INDEX "inbox_page" ON "notifications"."inbox" ("owner","updated","id");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_once" ON "notifications"."occurrences" ("owner","app","dedupe");--> statement-breakpoint
CREATE INDEX "inbox_history" ON "notifications"."occurrences" ("item","at");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_model" ON "knowledge"."indexes" ("owner","environment","app","model");--> statement-breakpoint
CREATE UNIQUE INDEX "connection_name" ON "ai"."connections" ("owner","environment","name");--> statement-breakpoint
CREATE UNIQUE INDEX "budget_scope" ON "ai"."limits" ("owner","environment","key");--> statement-breakpoint
CREATE UNIQUE INDEX "model_revision" ON "ai"."profiles" ("owner","environment","name","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "invocation_attempt" ON "ai"."requests" ("owner","environment","app","key","attempt");--> statement-breakpoint
CREATE INDEX "usage_period" ON "ai"."requests" ("owner","environment","started");--> statement-breakpoint
CREATE UNIQUE INDEX "instruction_revision" ON "library"."instructions" ("owner","environment","kind","name","revision");--> statement-breakpoint
CREATE INDEX "memory_scope" ON "library"."memories" ("owner","environment","app");--> statement-breakpoint
CREATE INDEX "agent_owner" ON "agents"."definitions" ("owner","app","active");--> statement-breakpoint
CREATE INDEX "agent_wake" ON "agents"."definitions" ("next");--> statement-breakpoint
CREATE INDEX "agent_queue" ON "agents"."runs" ("status","due");--> statement-breakpoint
CREATE INDEX "agent_children" ON "agents"."runs" ("parent");--> statement-breakpoint
CREATE INDEX "agent_history" ON "agents"."runs" ("owner","created");--> statement-breakpoint
CREATE INDEX "agent_retention" ON "agents"."runs" ("expires");--> statement-breakpoint
CREATE INDEX "recovery_latest" ON "recovery"."points" ("state","started");--> statement-breakpoint
CREATE UNIQUE INDEX "incident_occurrence" ON "telemetry"."incidents" ("environment","fingerprint","started");--> statement-breakpoint
CREATE INDEX "incident_recent" ON "telemetry"."incidents" ("environment","started","id");--> statement-breakpoint
CREATE INDEX "incident_notes" ON "telemetry"."notes" ("incident","at");--> statement-breakpoint
CREATE INDEX "mcp_owner" ON "mcp"."clients" ("owner");--> statement-breakpoint
CREATE INDEX "mcp_activity_client" ON "mcp"."invocations" ("client","started");--> statement-breakpoint
CREATE INDEX "mcp_session_client" ON "mcp"."sessions" ("client");--> statement-breakpoint
CREATE UNIQUE INDEX "occurrence_instant" ON "workflows"."occurrences" ("schedule","scheduled_at");--> statement-breakpoint
CREATE INDEX "occurrence_history" ON "workflows"."occurrences" ("schedule","submitted_at");--> statement-breakpoint
CREATE INDEX "schedules_due" ON "workflows"."schedules" ("paused","deleted","next_at");--> statement-breakpoint
CREATE INDEX "runs_ready" ON "workflows"."runs" ("status","due");--> statement-breakpoint
CREATE INDEX "runs_scope" ON "workflows"."runs" ("app","created");--> statement-breakpoint
CREATE INDEX "storage_dispatch" ON "storage"."events" ("published_at","created_at");--> statement-breakpoint
CREATE INDEX "move_blob" ON "storage"."moves" ("blob_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "blob_content" ON "storage"."blobs" ("app","owner","sha256","bytes") WHERE "deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "blob_location" ON "storage"."blobs" ("location","key");--> statement-breakpoint
CREATE UNIQUE INDEX "object_version" ON "storage"."objects" ("root_id","version");--> statement-breakpoint
CREATE INDEX "object_usage" ON "storage"."objects" ("app","owner","deleted_at");--> statement-breakpoint
CREATE INDEX "object_blob" ON "storage"."objects" ("blob_id");--> statement-breakpoint
CREATE INDEX "object_derivatives" ON "storage"."objects" ("source_id","variant");--> statement-breakpoint
CREATE INDEX "object_collection" ON "storage"."objects" ("collection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "upload_retry" ON "storage"."uploads" ("app","owner","principal","key_digest");--> statement-breakpoint
CREATE INDEX "upload_expiry" ON "storage"."uploads" ("state","expires_at");--> statement-breakpoint
CREATE INDEX "upload_drop" ON "storage"."uploads" ("drop_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "upload_location" ON "storage"."uploads" ("location","key");--> statement-breakpoint
CREATE INDEX "upload_candidate" ON "storage"."uploads" ("candidate_key");--> statement-breakpoint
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
ALTER TABLE "tide"."telegram_threads" ADD CONSTRAINT "telegram_threads_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_threads" ADD CONSTRAINT "telegram_threads_link_telegram_links_id_fkey" FOREIGN KEY ("link") REFERENCES "notifications"."telegram_links"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_threads" ADD CONSTRAINT "telegram_threads_ELd1Ic66LzQY_fkey" FOREIGN KEY ("user_id","conversation_id") REFERENCES "tide"."conversations"("user_id","id");--> statement-breakpoint
ALTER TABLE "tide"."trends" ADD CONSTRAINT "trends_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."trends" ADD CONSTRAINT "trends_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_account_id_accounts_user_id_id_fkey" FOREIGN KEY ("user_id","account_id") REFERENCES "tide"."accounts"("user_id","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_post_id_posts_user_id_x_post_id_fkey" FOREIGN KEY ("user_id","post_id") REFERENCES "tide"."posts"("user_id","x_post_id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."reply_windows" ADD CONSTRAINT "reply_windows_user_id_suggestion_id_suggestions_user_id_id_fkey" FOREIGN KEY ("user_id","suggestion_id") REFERENCES "tide"."suggestions"("user_id","id");--> statement-breakpoint
ALTER TABLE "core"."demo_items" ADD CONSTRAINT "demo_items_grant_invitations_id_fkey" FOREIGN KEY ("grant") REFERENCES "core"."invitations"("id");--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD CONSTRAINT "invitations_guest_id_guests_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "core"."guests"("id");--> statement-breakpoint
ALTER TABLE "core"."authorization_codes" ADD CONSTRAINT "authorization_codes_family_session_families_id_fkey" FOREIGN KEY ("family") REFERENCES "core"."session_families"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."app_sessions" ADD CONSTRAINT "app_sessions_family_session_families_id_fkey" FOREIGN KEY ("family") REFERENCES "core"."session_families"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."share_sessions" ADD CONSTRAINT "share_sessions_share_id_shares_id_fkey" FOREIGN KEY ("share_id") REFERENCES "core"."shares"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."share_uploads" ADD CONSTRAINT "share_uploads_share_id_shares_id_fkey" FOREIGN KEY ("share_id") REFERENCES "core"."shares"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "search"."embeddings" ADD CONSTRAINT "embeddings_app_kind_id_documents_app_kind_id_fkey" FOREIGN KEY ("app","kind","id") REFERENCES "search"."documents"("app","kind","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "events"."receipts" ADD CONSTRAINT "receipts_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."receipts" ADD CONSTRAINT "receipts_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "integrations"."authorizations" ADD CONSTRAINT "authorizations_reconnect_connections_id_fkey" FOREIGN KEY ("reconnect") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."bindings" ADD CONSTRAINT "bindings_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."grants" ADD CONSTRAINT "grants_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."targets" ADD CONSTRAINT "targets_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."attempts" ADD CONSTRAINT "attempts_delivery_deliveries_id_fkey" FOREIGN KEY ("delivery") REFERENCES "webhooks"."deliveries"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."deliveries" ADD CONSTRAINT "deliveries_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_occurrence_occurrences_id_fkey" FOREIGN KEY ("occurrence") REFERENCES "notifications"."occurrences"("id");--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_channel_channels_id_fkey" FOREIGN KEY ("channel") REFERENCES "notifications"."channels"("id");--> statement-breakpoint
ALTER TABLE "notifications"."occurrences" ADD CONSTRAINT "occurrences_item_inbox_id_fkey" FOREIGN KEY ("item") REFERENCES "notifications"."inbox"("id");--> statement-breakpoint
ALTER TABLE "agents"."steps" ADD CONSTRAINT "steps_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "agents"."runs"("id");--> statement-breakpoint
ALTER TABLE "telemetry"."notes" ADD CONSTRAINT "notes_incident_incidents_id_fkey" FOREIGN KEY ("incident") REFERENCES "telemetry"."incidents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."grants" ADD CONSTRAINT "grants_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD CONSTRAINT "invocations_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");--> statement-breakpoint
ALTER TABLE "mcp"."sessions" ADD CONSTRAINT "sessions_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");--> statement-breakpoint
ALTER TABLE "workflows"."machines" ADD CONSTRAINT "machines_id_devices_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."devices"("id");--> statement-breakpoint
ALTER TABLE "workflows"."occurrences" ADD CONSTRAINT "occurrences_schedule_schedules_id_fkey" FOREIGN KEY ("schedule") REFERENCES "workflows"."schedules"("id");--> statement-breakpoint
ALTER TABLE "workflows"."approvals" ADD CONSTRAINT "approvals_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."attempts" ADD CONSTRAINT "attempts_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."history" ADD CONSTRAINT "history_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."reports" ADD CONSTRAINT "reports_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."moves" ADD CONSTRAINT "moves_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_source_id_objects_id_fkey" FOREIGN KEY ("source_id") REFERENCES "storage"."objects"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_previous_id_objects_id_fkey" FOREIGN KEY ("previous_id") REFERENCES "storage"."objects"("id");--> statement-breakpoint
ALTER TABLE "storage"."upload_parts" ADD CONSTRAINT "upload_parts_upload_id_uploads_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "storage"."uploads"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT USAGE ON SCHEMA core TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.idempotency TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.identity_audit TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.demo_items, core.devices, core.guests, core.invitations, core.passkey_challenges, core.passkeys, core.owner, core.recovery_codes, core.session_families, core.authorization_codes, core.app_sessions, core.credentials, core.share_sessions, core.share_uploads, core.shares TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA storage TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.moves, storage.blobs, storage.objects, storage.quotas, storage.upload_parts, storage.uploads TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (published_at) ON storage.events TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA search TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.setting_revisions, core.setting_overrides, search.documents, search.embeddings, search.state, search.rebuilds TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.security_limits TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA workflows TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA workflows TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA events TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "events"."attempts", "events"."audit", "events"."deliveries", "events"."outbox", "events"."receipts", "events"."revisions", "events"."subscribers" TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.enabled_apps TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA integrations,webhooks,notifications TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA integrations,webhooks,notifications TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA ai,knowledge,library,agents,mcp TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA knowledge,library,agents,mcp TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA telemetry TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA telemetry TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA recovery TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT ON ALL TABLES IN SCHEMA recovery TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT ON storage.recovery_pins TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE ON SCHEMA tide TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tide TO envoyos_runtime;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA tide TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT ON "ai"."connections" TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "ai"."limits", "ai"."profiles", "ai"."requests" TO envoyos_runtime;
--> statement-breakpoint
INSERT INTO events.subscribers (id,capacity,retries) VALUES ('live',16,3),('search',4,5),('search.rebuild',2,3);
--> statement-breakpoint
CREATE FUNCTION events.publish(p_app text, p_name text, p_resource text, p_id text, p_revision bigint,
  p_trace text DEFAULT NULL, p_correlation uuid DEFAULT NULL, p_causation uuid DEFAULT NULL,
  p_version integer DEFAULT 1, p_subscribers jsonb DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  event_id uuid := gen_random_uuid();
  instant bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  next_revision bigint;
BEGIN
  INSERT INTO events.revisions AS current (app,resource,resource_id,revision)
    VALUES (p_app,p_resource,p_id,coalesce(p_revision,1))
    ON CONFLICT (app,resource,resource_id) DO UPDATE SET revision =
      greatest(current.revision + 1, excluded.revision)
    RETURNING revision INTO next_revision;
  INSERT INTO events.outbox (id,app,name,resource,resource_id,revision,version,occurred,trace,correlation,causation,payload)
    VALUES (event_id,p_app,p_name,p_resource,p_id,next_revision,p_version,instant,
      coalesce(p_trace,nullif(current_setting('envoyos.trace',true),''),replace(event_id::text,'-','')),
      coalesce(p_correlation,event_id),p_causation,jsonb_build_object('id',p_id));
  IF p_subscribers IS NULL THEN
    p_subscribers := CASE WHEN p_resource IN ('item','demo','file','public-file','report')
      THEN '["live","search"]'::jsonb ELSE '["live"]'::jsonb END;
  END IF;
  INSERT INTO events.deliveries(event,subscriber,due)
    SELECT event_id, value, instant FROM jsonb_array_elements_text(p_subscribers);
  RETURN event_id;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION events.invitation_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.created', 'invitation', NEW.id::text, NULL);
  END IF;
  IF NEW.guest_id IS NOT NULL AND OLD.guest_id IS NULL THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.accepted', 'invitation', NEW.id::text, NULL);
  END IF;
  IF NEW.confirmed AND OLD.confirmed IS NOT TRUE AND NOT NEW.revoked THEN
    PERFORM events.publish(NEW.app, 'identity.guest.granted', 'grant', NEW.id::text, NULL);
  END IF;
  IF NEW.revoked AND OLD.revoked IS NOT TRUE THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.revoked', 'invitation', NEW.id::text, NULL);
    IF OLD.confirmed THEN
      PERFORM events.publish(NEW.app, 'identity.guest.revoked', 'grant', NEW.id::text, NULL);
      PERFORM events.publish(NEW.app, 'demo.resource.deleted', 'demo', item.id::text, 2)
        FROM core.demo_items item WHERE item."grant" = NEW.id ORDER BY item.id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER invitation_events AFTER INSERT OR UPDATE ON core.invitations
FOR EACH ROW EXECUTE FUNCTION events.invitation_changed();
--> statement-breakpoint
CREATE FUNCTION events.demo_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invitation uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD."grant" ELSE NEW."grant" END;
  application text;
BEGIN
  SELECT app INTO STRICT application FROM core.invitations WHERE id = invitation;
  IF TG_OP = 'DELETE' THEN
    PERFORM events.publish(application, 'demo.resource.deleted', 'demo', OLD.id::text, 2);
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(application, 'demo.resource.created', 'demo', NEW.id::text, NULL);
  ELSIF NEW.message IS DISTINCT FROM OLD.message THEN
    PERFORM events.publish(application, 'demo.resource.updated', 'demo', NEW.id::text, 2);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER demo_events AFTER INSERT OR UPDATE OR DELETE ON core.demo_items
FOR EACH ROW EXECUTE FUNCTION events.demo_changed();
--> statement-breakpoint
CREATE FUNCTION events.device_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner IS NULL THEN RETURN NULL; END IF;
  IF NEW.revoked AND OLD.revoked IS NOT TRUE THEN
    PERFORM events.publish(NEW.app, 'identity.device.revoked', 'device', NEW.id::text, NULL);
    IF NEW.kind = 'worker' THEN
      PERFORM events.publish(NEW.app, 'machine.revoked', 'machine', NEW.id::text, NULL);
    END IF;
  ELSIF NEW.token_digest IS NOT NULL AND OLD.token_digest IS NULL THEN
    PERFORM events.publish(NEW.app, 'identity.device.paired', 'device', NEW.id::text, NULL);
    IF NEW.kind = 'worker' THEN
      PERFORM events.publish(NEW.app, 'machine.paired', 'machine', NEW.id::text, NULL);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER device_events AFTER INSERT OR UPDATE OF token_digest, revoked ON core.devices
FOR EACH ROW EXECUTE FUNCTION events.device_changed();
--> statement-breakpoint
CREATE FUNCTION events.machine_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF (NEW.advertised > 0) = (COALESCE(OLD.advertised, 0) > 0) THEN RETURN NULL; END IF;
  SELECT app INTO STRICT application FROM core.devices WHERE id = NEW.id;
  PERFORM events.publish(application,
    CASE WHEN NEW.advertised > 0 THEN 'machine.online' ELSE 'machine.offline' END,
    'machine', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER machine_events AFTER INSERT OR UPDATE OF advertised ON workflows.machines
FOR EACH ROW EXECUTE FUNCTION events.machine_changed();
--> statement-breakpoint
CREATE FUNCTION events.share_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.audience = 'public' THEN
    PERFORM events.publish(NEW.app,
      CASE WHEN NEW.revoked_at IS NULL THEN 'sharing.publication.created' ELSE 'sharing.publication.withdrawn' END,
      'public-file', NEW.id::text, NULL);
  ELSE
    PERFORM events.publish(NEW.app,
      CASE WHEN NEW.revoked_at IS NULL THEN 'sharing.link.created' ELSE 'sharing.link.revoked' END,
      'share', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER share_created AFTER INSERT ON core.shares
FOR EACH ROW EXECUTE FUNCTION events.share_changed();
--> statement-breakpoint
CREATE TRIGGER share_withdrawn AFTER UPDATE OF revoked_at ON core.shares
FOR EACH ROW WHEN (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at)
EXECUTE FUNCTION events.share_changed();
--> statement-breakpoint
CREATE FUNCTION events.object_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.deleted_at IS NULL THEN
      PERFORM events.publish(OLD.app, 'storage.object.deleted', 'file', OLD.id::text, OLD.created_at + 1);
    END IF;
  ELSIF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    PERFORM events.publish(NEW.app, 'storage.object.deleted', 'file', NEW.id::text, greatest(NEW.created_at + 1, NEW.deleted_at));
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'storage.object.created', 'file', NEW.id::text, greatest(1, NEW.created_at));
  ELSIF NEW IS DISTINCT FROM OLD THEN
    PERFORM events.publish(NEW.app, 'storage.object.updated', 'file', NEW.id::text, NEW.created_at + 1);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER object_events AFTER INSERT OR UPDATE OR DELETE ON storage.objects
FOR EACH ROW EXECUTE FUNCTION events.object_changed();
--> statement-breakpoint
CREATE FUNCTION events.upload_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('completed', 'failed', 'expired', 'aborted') AND NEW.state IS DISTINCT FROM OLD.state THEN
    PERFORM events.publish(NEW.app, 'storage.upload.' || NEW.state, 'upload', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER upload_events AFTER INSERT OR UPDATE OF state ON storage.uploads
FOR EACH ROW EXECUTE FUNCTION events.upload_changed();
--> statement-breakpoint
CREATE FUNCTION events.run_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  action text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.sequence = OLD.sequence AND NEW.status = OLD.status THEN RETURN NULL; END IF;
  action := CASE
    WHEN TG_OP = 'INSERT' THEN 'created'
    WHEN NEW.status = 'running' AND OLD.status <> 'running' THEN 'started'
    WHEN NEW.status IN ('completed', 'cancelled', 'failed', 'timed_out') THEN NEW.status
    ELSE 'updated'
  END;
  PERFORM events.publish(NEW.app, 'workflow.run.' || action, 'run', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER run_events AFTER INSERT OR UPDATE OF sequence, status ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.run_changed();
--> statement-breakpoint
CREATE FUNCTION events.approval_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.decision IS NOT DISTINCT FROM OLD.decision THEN RETURN NULL; END IF;
  SELECT app INTO STRICT application FROM workflows.runs WHERE id = NEW.run;
  PERFORM events.publish(application,
    CASE WHEN NEW.decision IS NULL THEN 'workflow.approval.requested' ELSE 'workflow.approval.resolved' END,
    'approval', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER approval_events AFTER INSERT OR UPDATE OF decision ON workflows.approvals
FOR EACH ROW EXECUTE FUNCTION events.approval_changed();
--> statement-breakpoint
CREATE FUNCTION events.report_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF NEW.published IS NOT DISTINCT FROM OLD.published AND NEW.compensated IS NOT DISTINCT FROM OLD.compensated THEN
    RETURN NULL;
  END IF;
  SELECT app INTO STRICT application FROM workflows.runs WHERE id = NEW.run;
  PERFORM events.publish(application,
    CASE WHEN NEW.compensated IS NULL THEN 'workflow.report.published' ELSE 'workflow.report.withdrawn' END,
    'report', NEW.run::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER report_events AFTER INSERT OR UPDATE OF published, compensated ON workflows.reports
FOR EACH ROW EXECUTE FUNCTION events.report_changed();
--> statement-breakpoint
INSERT INTO events.subscribers (id,capacity,retries) VALUES ('webhooks',4,5),('inbox',4,5);
--> statement-breakpoint
CREATE FUNCTION events.integration_subscribers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.name IN ('workflow.run.failed','workflow.approval.requested','integration.failed','integration.approval') THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'inbox',NEW.occurred);
  END IF;
  IF EXISTS (SELECT 1 FROM webhooks.endpoints WHERE enabled AND destination IS NOT NULL
    AND app=NEW.app AND NEW.name=ANY(events) AND since<=NEW.occurred) THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'webhooks',NEW.occurred);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER integration_subscriptions AFTER INSERT ON events.outbox FOR EACH ROW EXECUTE FUNCTION events.integration_subscribers();

--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.paused_schedules, core.workload_attempts, storage.native_objects TO envoyos_runtime;

--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.blocked_capabilities TO envoyos_runtime;
