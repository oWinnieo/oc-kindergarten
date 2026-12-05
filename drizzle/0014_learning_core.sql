CREATE TABLE "agent_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"agent_id" text NOT NULL,
	"skill_id" uuid NOT NULL,
	"status" text NOT NULL,
	"source_commit" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_skills_status_check" CHECK ("agent_skills"."status" in ('installed', 'uninstalled', 'install_failed'))
);
--> statement-breakpoint
CREATE TABLE "course_skills" (
	"course_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"schema_version" integer DEFAULT 1 NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"suitable_agents" text[] DEFAULT '{}'::text[] NOT NULL,
	"estimated_minutes" integer,
	"owner_view" text NOT NULL,
	"agent_view" text NOT NULL,
	"checkpoints" text[] DEFAULT '{}'::text[] NOT NULL,
	"content_hash" text NOT NULL,
	"change_note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"source" text DEFAULT 'repo' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"area" text DEFAULT 'beginner' NOT NULL,
	"kind" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"current_version_id" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "courses_slug_unique" UNIQUE("slug"),
	CONSTRAINT "courses_source_check" CHECK ("courses"."source" in ('repo', 'editor')),
	CONSTRAINT "courses_status_check" CHECK ("courses"."status" in ('draft', 'in_review', 'published', 'archived')),
	CONSTRAINT "courses_area_check" CHECK ("courses"."area" in ('beginner', 'advanced', 'expert')),
	CONSTRAINT "courses_kind_check" CHECK ("courses"."kind" in ('foundation', 'capability'))
);
--> statement-breakpoint
CREATE TABLE "lesson_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"agent_id" text NOT NULL,
	"course_id" uuid NOT NULL,
	"course_version" integer NOT NULL,
	"owner_role" text NOT NULL,
	"status" text NOT NULL,
	"rating" integer,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"learned_at" timestamp with time zone,
	"passed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_progress_status_check" CHECK ("lesson_progress"."status" in ('learning', 'learned', 'passed', 'exempted', 'unsuitable', 'failed')),
	CONSTRAINT "lesson_progress_role_check" CHECK ("lesson_progress"."owner_role" in ('observer', 'assistant', 'co_learner')),
	CONSTRAINT "lesson_progress_rating_check" CHECK ("lesson_progress"."rating" is null or ("lesson_progress"."rating" between 1 and 5 and "lesson_progress"."status" = 'passed'))
);
--> statement-breakpoint
CREATE TABLE "lesson_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"kind" text NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"agent_id" text NOT NULL,
	"course_id" uuid,
	"course_version" integer,
	"skill_id" uuid,
	"owner_role" text NOT NULL,
	"checkpoint_keys" text[] NOT NULL,
	"checkpoints" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "lesson_sessions_kind_check" CHECK ("lesson_sessions"."kind" in ('learn', 'uninstall')),
	CONSTRAINT "lesson_sessions_status_check" CHECK ("lesson_sessions"."status" in ('open', 'completed', 'unsuitable', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "skill_likes" (
	"skill_id" uuid NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"source" text DEFAULT 'repo' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"origin" text NOT NULL,
	"name" text NOT NULL,
	"summary" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"suitable_agents" text[] DEFAULT '{}'::text[] NOT NULL,
	"source_url" text NOT NULL,
	"source_commit" text,
	"license" text NOT NULL,
	"license_note" text,
	"author" text NOT NULL,
	"author_url" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"content_hash" text,
	"bundle" jsonb,
	"submitted_by" uuid,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_slug_unique" UNIQUE("slug"),
	CONSTRAINT "skills_source_check" CHECK ("skills"."source" in ('repo', 'editor', 'github_import', 'submission')),
	CONSTRAINT "skills_status_check" CHECK ("skills"."status" in ('draft', 'in_review', 'published', 'archived')),
	CONSTRAINT "skills_origin_check" CHECK ("skills"."origin" in ('official', 'third_party', 'community'))
);
--> statement-breakpoint
ALTER TABLE "agent_skills" ADD CONSTRAINT "agent_skills_parent_user_id_parent_users_id_fk" FOREIGN KEY ("parent_user_id") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_skills" ADD CONSTRAINT "agent_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_skills" ADD CONSTRAINT "course_skills_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_skills" ADD CONSTRAINT "course_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_created_by_parent_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_parent_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_updated_by_parent_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_reviewed_by_parent_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_parent_user_id_parent_users_id_fk" FOREIGN KEY ("parent_user_id") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_sessions" ADD CONSTRAINT "lesson_sessions_parent_user_id_parent_users_id_fk" FOREIGN KEY ("parent_user_id") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_sessions" ADD CONSTRAINT "lesson_sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_sessions" ADD CONSTRAINT "lesson_sessions_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_likes" ADD CONSTRAINT "skill_likes_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_likes" ADD CONSTRAINT "skill_likes_parent_user_id_parent_users_id_fk" FOREIGN KEY ("parent_user_id") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_submitted_by_parent_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_reviewed_by_parent_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_skills_agent_skill_uq" ON "agent_skills" USING btree ("agent_id","skill_id");--> statement-breakpoint
CREATE INDEX "agent_skills_parent_idx" ON "agent_skills" USING btree ("parent_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_skills_pair_uq" ON "course_skills" USING btree ("course_id","skill_id");--> statement-breakpoint
CREATE INDEX "course_skills_skill_idx" ON "course_skills" USING btree ("skill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "course_versions_course_version_uq" ON "course_versions" USING btree ("course_id","version");--> statement-breakpoint
CREATE INDEX "courses_status_order_idx" ON "courses" USING btree ("status","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_progress_agent_course_uq" ON "lesson_progress" USING btree ("agent_id","course_id");--> statement-breakpoint
CREATE INDEX "lesson_progress_parent_idx" ON "lesson_progress" USING btree ("parent_user_id");--> statement-breakpoint
CREATE INDEX "lesson_progress_course_idx" ON "lesson_progress" USING btree ("course_id","status");--> statement-breakpoint
CREATE INDEX "lesson_sessions_agent_idx" ON "lesson_sessions" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "lesson_sessions_parent_idx" ON "lesson_sessions" USING btree ("parent_user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "skill_likes_pair_uq" ON "skill_likes" USING btree ("skill_id","parent_user_id");--> statement-breakpoint
CREATE INDEX "skills_status_order_idx" ON "skills" USING btree ("status","sort_order");