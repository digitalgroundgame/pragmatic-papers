import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_campaigns_shows" ADD VALUE 'card';
  ALTER TYPE "public"."enum__campaigns_v_version_shows" ADD VALUE 'card';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "campaigns" ALTER COLUMN "shows" SET DATA TYPE text;
  ALTER TABLE "campaigns" ALTER COLUMN "shows" SET DEFAULT 'newsletter'::text;
  DROP TYPE "public"."enum_campaigns_shows";
  CREATE TYPE "public"."enum_campaigns_shows" AS ENUM('newsletter', 'message');
  ALTER TABLE "campaigns" ALTER COLUMN "shows" SET DEFAULT 'newsletter'::"public"."enum_campaigns_shows";
  ALTER TABLE "campaigns" ALTER COLUMN "shows" SET DATA TYPE "public"."enum_campaigns_shows" USING "shows"::"public"."enum_campaigns_shows";
  ALTER TABLE "_campaigns_v" ALTER COLUMN "version_shows" SET DATA TYPE text;
  ALTER TABLE "_campaigns_v" ALTER COLUMN "version_shows" SET DEFAULT 'newsletter'::text;
  DROP TYPE "public"."enum__campaigns_v_version_shows";
  CREATE TYPE "public"."enum__campaigns_v_version_shows" AS ENUM('newsletter', 'message');
  ALTER TABLE "_campaigns_v" ALTER COLUMN "version_shows" SET DEFAULT 'newsletter'::"public"."enum__campaigns_v_version_shows";
  ALTER TABLE "_campaigns_v" ALTER COLUMN "version_shows" SET DATA TYPE "public"."enum__campaigns_v_version_shows" USING "version_shows"::"public"."enum__campaigns_v_version_shows";`)
}
