import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_article_flags_reasons" AS ENUM('hero', 'title', 'seo', 'meta-image', 'copy-edit', 'other');
  CREATE TYPE "public"."enum_article_flags_status" AS ENUM('open', 'fixed');
  CREATE TABLE "article_flags_reasons" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_article_flags_reasons",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "article_flags" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"article_id" integer NOT NULL,
  	"note" varchar,
  	"status" "enum_article_flags_status" DEFAULT 'open' NOT NULL,
  	"flagged_by_id" integer,
  	"fixed_by_id" integer,
  	"fixed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "article_flags_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "experiments_article_flags" boolean DEFAULT false;
  ALTER TABLE "article_flags_reasons" ADD CONSTRAINT "article_flags_reasons_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."article_flags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "article_flags" ADD CONSTRAINT "article_flags_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "article_flags" ADD CONSTRAINT "article_flags_flagged_by_id_users_id_fk" FOREIGN KEY ("flagged_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "article_flags" ADD CONSTRAINT "article_flags_fixed_by_id_users_id_fk" FOREIGN KEY ("fixed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "article_flags_reasons_order_idx" ON "article_flags_reasons" USING btree ("order");
  CREATE INDEX "article_flags_reasons_parent_idx" ON "article_flags_reasons" USING btree ("parent_id");
  CREATE INDEX "article_flags_article_idx" ON "article_flags" USING btree ("article_id");
  CREATE INDEX "article_flags_status_idx" ON "article_flags" USING btree ("status");
  CREATE INDEX "article_flags_flagged_by_idx" ON "article_flags" USING btree ("flagged_by_id");
  CREATE INDEX "article_flags_fixed_by_idx" ON "article_flags" USING btree ("fixed_by_id");
  CREATE INDEX "article_flags_updated_at_idx" ON "article_flags" USING btree ("updated_at");
  CREATE INDEX "article_flags_created_at_idx" ON "article_flags" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_article_flags_fk" FOREIGN KEY ("article_flags_id") REFERENCES "public"."article_flags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_article_flags_id_idx" ON "payload_locked_documents_rels" USING btree ("article_flags_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "article_flags_reasons" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "article_flags" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "article_flags_reasons" CASCADE;
  DROP TABLE "article_flags" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_article_flags_fk";
  
  DROP INDEX "payload_locked_documents_rels_article_flags_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "article_flags_id";
  ALTER TABLE "site_settings" DROP COLUMN "experiments_article_flags";
  DROP TYPE "public"."enum_article_flags_reasons";
  DROP TYPE "public"."enum_article_flags_status";`)
}
