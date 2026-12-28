import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "article_flags" ADD COLUMN "reply" varchar;
  ALTER TABLE "article_flags" ADD COLUMN "ready_at" timestamp(3) with time zone;
  ALTER TABLE "article_flags" ADD COLUMN "ready_by_id" integer;
  ALTER TABLE "article_flags" ADD CONSTRAINT "article_flags_ready_by_id_users_id_fk" FOREIGN KEY ("ready_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "article_flags_ready_by_idx" ON "article_flags" USING btree ("ready_by_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "article_flags" DROP CONSTRAINT "article_flags_ready_by_id_users_id_fk";
  
  DROP INDEX "article_flags_ready_by_idx";
  ALTER TABLE "article_flags" DROP COLUMN "reply";
  ALTER TABLE "article_flags" DROP COLUMN "ready_at";
  ALTER TABLE "article_flags" DROP COLUMN "ready_by_id";`)
}
