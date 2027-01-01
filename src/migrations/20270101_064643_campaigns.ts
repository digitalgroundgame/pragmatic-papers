import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_campaigns_popup_sections" AS ENUM('home', 'articles', 'volumes', 'topics', 'contributors');
  CREATE TYPE "public"."enum_campaigns_shows" AS ENUM('newsletter', 'message', 'card');
  CREATE TYPE "public"."enum_campaigns_message_button_type" AS ENUM('reference', 'custom');
  CREATE TYPE "public"."enum_campaigns_message_button_variant" AS ENUM('link', 'default', 'outline', 'ghost', 'branded');
  CREATE TYPE "public"."enum_campaigns_audience" AS ENUM('signedOut', 'signedIn', 'everyone');
  CREATE TYPE "public"."enum_campaigns_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__campaigns_v_version_popup_sections" AS ENUM('home', 'articles', 'volumes', 'topics', 'contributors');
  CREATE TYPE "public"."enum__campaigns_v_version_shows" AS ENUM('newsletter', 'message', 'card');
  CREATE TYPE "public"."enum__campaigns_v_version_message_button_type" AS ENUM('reference', 'custom');
  CREATE TYPE "public"."enum__campaigns_v_version_message_button_variant" AS ENUM('link', 'default', 'outline', 'ghost', 'branded');
  CREATE TYPE "public"."enum__campaigns_v_version_audience" AS ENUM('signedOut', 'signedIn', 'everyone');
  CREATE TYPE "public"."enum__campaigns_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "campaigns_popup_sections" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_campaigns_popup_sections",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "campaigns" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"_order" varchar,
  	"name" varchar,
  	"shows" "enum_campaigns_shows" DEFAULT 'newsletter',
  	"message_heading" varchar,
  	"message_text" varchar,
  	"message_button_type" "enum_campaigns_message_button_type" DEFAULT 'reference',
  	"message_button_new_tab" boolean,
  	"message_button_variant" "enum_campaigns_message_button_variant" DEFAULT 'branded',
  	"message_button_url" varchar,
  	"message_button_label" varchar,
  	"audience" "enum_campaigns_audience" DEFAULT 'signedOut',
  	"popup_delay" numeric DEFAULT 5,
  	"popup_cooldown" numeric DEFAULT 30,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_campaigns_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "campaigns_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pages_id" integer,
  	"volumes_id" integer,
  	"articles_id" integer,
  	"topics_id" integer
  );
  
  CREATE TABLE "_campaigns_v_version_popup_sections" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum__campaigns_v_version_popup_sections",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "_campaigns_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version__order" varchar,
  	"version_name" varchar,
  	"version_shows" "enum__campaigns_v_version_shows" DEFAULT 'newsletter',
  	"version_message_heading" varchar,
  	"version_message_text" varchar,
  	"version_message_button_type" "enum__campaigns_v_version_message_button_type" DEFAULT 'reference',
  	"version_message_button_new_tab" boolean,
  	"version_message_button_variant" "enum__campaigns_v_version_message_button_variant" DEFAULT 'branded',
  	"version_message_button_url" varchar,
  	"version_message_button_label" varchar,
  	"version_audience" "enum__campaigns_v_version_audience" DEFAULT 'signedOut',
  	"version_popup_delay" numeric DEFAULT 5,
  	"version_popup_cooldown" numeric DEFAULT 30,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__campaigns_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_campaigns_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pages_id" integer,
  	"volumes_id" integer,
  	"articles_id" integer,
  	"topics_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "campaigns_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "experiments_campaigns" boolean DEFAULT false;
  ALTER TABLE "campaigns_popup_sections" ADD CONSTRAINT "campaigns_popup_sections_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "campaigns_rels" ADD CONSTRAINT "campaigns_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "campaigns_rels" ADD CONSTRAINT "campaigns_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "campaigns_rels" ADD CONSTRAINT "campaigns_rels_volumes_fk" FOREIGN KEY ("volumes_id") REFERENCES "public"."volumes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "campaigns_rels" ADD CONSTRAINT "campaigns_rels_articles_fk" FOREIGN KEY ("articles_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "campaigns_rels" ADD CONSTRAINT "campaigns_rels_topics_fk" FOREIGN KEY ("topics_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_campaigns_v_version_popup_sections" ADD CONSTRAINT "_campaigns_v_version_popup_sections_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_campaigns_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_campaigns_v" ADD CONSTRAINT "_campaigns_v_parent_id_campaigns_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."campaigns"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_campaigns_v_rels" ADD CONSTRAINT "_campaigns_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_campaigns_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_campaigns_v_rels" ADD CONSTRAINT "_campaigns_v_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_campaigns_v_rels" ADD CONSTRAINT "_campaigns_v_rels_volumes_fk" FOREIGN KEY ("volumes_id") REFERENCES "public"."volumes"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_campaigns_v_rels" ADD CONSTRAINT "_campaigns_v_rels_articles_fk" FOREIGN KEY ("articles_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_campaigns_v_rels" ADD CONSTRAINT "_campaigns_v_rels_topics_fk" FOREIGN KEY ("topics_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "campaigns_popup_sections_order_idx" ON "campaigns_popup_sections" USING btree ("order");
  CREATE INDEX "campaigns_popup_sections_parent_idx" ON "campaigns_popup_sections" USING btree ("parent_id");
  CREATE INDEX "campaigns__order_idx" ON "campaigns" USING btree ("_order");
  CREATE INDEX "campaigns_updated_at_idx" ON "campaigns" USING btree ("updated_at");
  CREATE INDEX "campaigns_created_at_idx" ON "campaigns" USING btree ("created_at");
  CREATE INDEX "campaigns__status_idx" ON "campaigns" USING btree ("_status");
  CREATE INDEX "campaigns_rels_order_idx" ON "campaigns_rels" USING btree ("order");
  CREATE INDEX "campaigns_rels_parent_idx" ON "campaigns_rels" USING btree ("parent_id");
  CREATE INDEX "campaigns_rels_path_idx" ON "campaigns_rels" USING btree ("path");
  CREATE INDEX "campaigns_rels_pages_id_idx" ON "campaigns_rels" USING btree ("pages_id");
  CREATE INDEX "campaigns_rels_volumes_id_idx" ON "campaigns_rels" USING btree ("volumes_id");
  CREATE INDEX "campaigns_rels_articles_id_idx" ON "campaigns_rels" USING btree ("articles_id");
  CREATE INDEX "campaigns_rels_topics_id_idx" ON "campaigns_rels" USING btree ("topics_id");
  CREATE INDEX "_campaigns_v_version_popup_sections_order_idx" ON "_campaigns_v_version_popup_sections" USING btree ("order");
  CREATE INDEX "_campaigns_v_version_popup_sections_parent_idx" ON "_campaigns_v_version_popup_sections" USING btree ("parent_id");
  CREATE INDEX "_campaigns_v_parent_idx" ON "_campaigns_v" USING btree ("parent_id");
  CREATE INDEX "_campaigns_v_version_version__order_idx" ON "_campaigns_v" USING btree ("version__order");
  CREATE INDEX "_campaigns_v_version_version_updated_at_idx" ON "_campaigns_v" USING btree ("version_updated_at");
  CREATE INDEX "_campaigns_v_version_version_created_at_idx" ON "_campaigns_v" USING btree ("version_created_at");
  CREATE INDEX "_campaigns_v_version_version__status_idx" ON "_campaigns_v" USING btree ("version__status");
  CREATE INDEX "_campaigns_v_created_at_idx" ON "_campaigns_v" USING btree ("created_at");
  CREATE INDEX "_campaigns_v_updated_at_idx" ON "_campaigns_v" USING btree ("updated_at");
  CREATE INDEX "_campaigns_v_latest_idx" ON "_campaigns_v" USING btree ("latest");
  CREATE INDEX "_campaigns_v_autosave_idx" ON "_campaigns_v" USING btree ("autosave");
  CREATE INDEX "_campaigns_v_rels_order_idx" ON "_campaigns_v_rels" USING btree ("order");
  CREATE INDEX "_campaigns_v_rels_parent_idx" ON "_campaigns_v_rels" USING btree ("parent_id");
  CREATE INDEX "_campaigns_v_rels_path_idx" ON "_campaigns_v_rels" USING btree ("path");
  CREATE INDEX "_campaigns_v_rels_pages_id_idx" ON "_campaigns_v_rels" USING btree ("pages_id");
  CREATE INDEX "_campaigns_v_rels_volumes_id_idx" ON "_campaigns_v_rels" USING btree ("volumes_id");
  CREATE INDEX "_campaigns_v_rels_articles_id_idx" ON "_campaigns_v_rels" USING btree ("articles_id");
  CREATE INDEX "_campaigns_v_rels_topics_id_idx" ON "_campaigns_v_rels" USING btree ("topics_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_campaigns_fk" FOREIGN KEY ("campaigns_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_campaigns_id_idx" ON "payload_locked_documents_rels" USING btree ("campaigns_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "campaigns_popup_sections" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "campaigns" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "campaigns_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_campaigns_v_version_popup_sections" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_campaigns_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_campaigns_v_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "campaigns_popup_sections" CASCADE;
  DROP TABLE "campaigns" CASCADE;
  DROP TABLE "campaigns_rels" CASCADE;
  DROP TABLE "_campaigns_v_version_popup_sections" CASCADE;
  DROP TABLE "_campaigns_v" CASCADE;
  DROP TABLE "_campaigns_v_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_campaigns_fk";
  
  DROP INDEX "payload_locked_documents_rels_campaigns_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "campaigns_id";
  ALTER TABLE "site_settings" DROP COLUMN "experiments_campaigns";
  DROP TYPE "public"."enum_campaigns_popup_sections";
  DROP TYPE "public"."enum_campaigns_shows";
  DROP TYPE "public"."enum_campaigns_message_button_type";
  DROP TYPE "public"."enum_campaigns_message_button_variant";
  DROP TYPE "public"."enum_campaigns_audience";
  DROP TYPE "public"."enum_campaigns_status";
  DROP TYPE "public"."enum__campaigns_v_version_popup_sections";
  DROP TYPE "public"."enum__campaigns_v_version_shows";
  DROP TYPE "public"."enum__campaigns_v_version_message_button_type";
  DROP TYPE "public"."enum__campaigns_v_version_message_button_variant";
  DROP TYPE "public"."enum__campaigns_v_version_audience";
  DROP TYPE "public"."enum__campaigns_v_version_status";`)
}
