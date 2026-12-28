import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "article_flags" DROP CONSTRAINT "article_flags_ready_by_id_users_id_fk";
  
  DROP INDEX "article_flags_ready_by_idx";
  ALTER TABLE "article_flags" DROP COLUMN "reply";
  ALTER TABLE "article_flags" DROP COLUMN "ready_at";
  ALTER TABLE "article_flags" DROP COLUMN "ready_by_id";
  CREATE TYPE "public"."enum_article_flags_messages_kind" AS ENUM('ready', 'not-yet', 'reply');
  CREATE TYPE "public"."enum_article_flags_waiting_on" AS ENUM('writers', 'editor');
  CREATE TABLE "article_flags_messages" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_article_flags_messages_kind",
  	"body" varchar,
  	"by_id" integer,
  	"at" timestamp(3) with time zone
  );
  
  ALTER TABLE "article_flags" ADD COLUMN "waiting_on" "enum_article_flags_waiting_on" DEFAULT 'writers';
  ALTER TABLE "article_flags_messages" ADD CONSTRAINT "article_flags_messages_by_id_users_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "article_flags_messages" ADD CONSTRAINT "article_flags_messages_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."article_flags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "article_flags_messages_order_idx" ON "article_flags_messages" USING btree ("_order");
  CREATE INDEX "article_flags_messages_parent_id_idx" ON "article_flags_messages" USING btree ("_parent_id");
  CREATE INDEX "article_flags_messages_by_idx" ON "article_flags_messages" USING btree ("by_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "article_flags_messages" CASCADE;
  ALTER TABLE "article_flags" DROP COLUMN "waiting_on";
  DROP TYPE "public"."enum_article_flags_messages_kind";
  DROP TYPE "public"."enum_article_flags_waiting_on";
  ALTER TABLE "article_flags" ADD COLUMN "reply" varchar;
  ALTER TABLE "article_flags" ADD COLUMN "ready_at" timestamp(3) with time zone;
  ALTER TABLE "article_flags" ADD COLUMN "ready_by_id" integer;
  ALTER TABLE "article_flags" ADD CONSTRAINT "article_flags_ready_by_id_users_id_fk" FOREIGN KEY ("ready_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "article_flags_ready_by_idx" ON "article_flags" USING btree ("ready_by_id");`)
}
