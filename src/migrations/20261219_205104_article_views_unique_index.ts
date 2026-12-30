import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "article_views" DROP CONSTRAINT "article_views_pkey";
  CREATE UNIQUE INDEX "article_views_article_day_idx" ON "article_views" USING btree ("article_id","day");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "article_views_article_day_idx";
  ALTER TABLE "article_views" ADD CONSTRAINT "article_views_pkey" PRIMARY KEY("article_id","day");`)
}
