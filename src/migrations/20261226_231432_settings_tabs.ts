import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" ADD COLUMN "comments_max_depth" numeric DEFAULT 5 NOT NULL;
  ALTER TABLE "site_settings" ADD COLUMN "comments_violation_threshold" numeric DEFAULT 3 NOT NULL;
  ALTER TABLE "site_settings" ADD COLUMN "comments_violation_window_days" numeric DEFAULT 30 NOT NULL;
  ALTER TABLE "site_settings" ADD COLUMN "comments_max_links" numeric DEFAULT 2 NOT NULL;
  ALTER TABLE "site_settings" ADD COLUMN "comments_block_duplicates" boolean DEFAULT true;
  ALTER TABLE "site_settings" ADD COLUMN "comments_require_verified_email" boolean DEFAULT false;
  ALTER TABLE "site_settings" ADD COLUMN "likes_show_counts" boolean DEFAULT false;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" DROP COLUMN "comments_max_depth";
  ALTER TABLE "site_settings" DROP COLUMN "comments_violation_threshold";
  ALTER TABLE "site_settings" DROP COLUMN "comments_violation_window_days";
  ALTER TABLE "site_settings" DROP COLUMN "comments_max_links";
  ALTER TABLE "site_settings" DROP COLUMN "comments_block_duplicates";
  ALTER TABLE "site_settings" DROP COLUMN "comments_require_verified_email";
  ALTER TABLE "site_settings" DROP COLUMN "likes_show_counts";`)
}
