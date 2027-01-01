import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "articles_read" ADD COLUMN "read_on" varchar;
  ALTER TABLE "articles_read" ADD COLUMN "read_hour" numeric;
  ALTER TABLE "articles_read" ADD COLUMN "finished_at" timestamp(3) with time zone;
  ALTER TABLE "articles_read" ADD COLUMN "listened_at" timestamp(3) with time zone;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "articles_read" DROP COLUMN "read_on";
  ALTER TABLE "articles_read" DROP COLUMN "read_hour";
  ALTER TABLE "articles_read" DROP COLUMN "finished_at";
  ALTER TABLE "articles_read" DROP COLUMN "listened_at";`)
}
