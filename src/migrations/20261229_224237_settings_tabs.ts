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
  // Carry over what each site saved in Comment settings and Like settings. Their tables stay
  // for now, so a deploy's old container can still read them.
  await db.execute(sql`
   UPDATE "site_settings" SET
    "comments_max_depth" = c."max_depth",
    "comments_violation_threshold" = c."violation_threshold",
    "comments_violation_window_days" = c."violation_window_days",
    "comments_max_links" = c."max_links",
    "comments_block_duplicates" = c."block_duplicates",
    "comments_require_verified_email" = c."require_verified_email"
   FROM "comment_settings" c;
   UPDATE "site_settings" SET "likes_show_counts" = l."show_counts" FROM "like_settings" l;`)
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
