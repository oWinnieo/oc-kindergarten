CREATE TABLE "feedback_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parent_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_user_id" uuid NOT NULL,
	"category_id" uuid,
	"category_label" text NOT NULL,
	"agent_id" text,
	"agent_name" text,
	"message" text NOT NULL,
	"context" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"screenshots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"teacher_reply" text,
	"internal_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"replied_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "parent_feedback_status_check" CHECK ("parent_feedback"."status" in ('open', 'in_progress', 'resolved'))
);
--> statement-breakpoint
ALTER TABLE "parent_feedback" ADD CONSTRAINT "parent_feedback_parent_user_id_parent_users_id_fk" FOREIGN KEY ("parent_user_id") REFERENCES "public"."parent_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parent_feedback" ADD CONSTRAINT "parent_feedback_category_id_feedback_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."feedback_categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_categories_order_idx" ON "feedback_categories" USING btree ("enabled","sort_order");--> statement-breakpoint
CREATE INDEX "parent_feedback_status_created_idx" ON "parent_feedback" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "parent_feedback_parent_created_idx" ON "parent_feedback" USING btree ("parent_user_id","created_at");--> statement-breakpoint
INSERT INTO "feedback_categories" ("label", "sort_order") VALUES
	('宝宝显示或控制不对', 10),
	('入园卡住', 20),
	('AI 连不上', 30),
	('转学/毕业问题', 40),
	('其他', 90);
