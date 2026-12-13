import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_site_settings_articles_footnote_markers" AS ENUM('brackets', 'number', 'parens');
  ALTER TABLE "site_settings" ADD COLUMN "articles_footnote_markers" "enum_site_settings_articles_footnote_markers" DEFAULT 'brackets' NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_settings" DROP COLUMN "articles_footnote_markers";
  DROP TYPE "public"."enum_site_settings_articles_footnote_markers";`)
}
