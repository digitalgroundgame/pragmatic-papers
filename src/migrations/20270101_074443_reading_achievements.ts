import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_achievements_rule" ADD VALUE 'firstListen' BEFORE 'verified';
  ALTER TYPE "public"."enum_achievements_rule" ADD VALUE 'firstComment' BEFORE 'verified';
  ALTER TYPE "public"."enum_achievements_rule" ADD VALUE 'firstVolume' BEFORE 'verified';
  ALTER TYPE "public"."enum_achievements_rule" ADD VALUE 'fiveTopics' BEFORE 'verified';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "achievements" ALTER COLUMN "rule" SET DATA TYPE text;
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DEFAULT 'manual'::text;
  DROP TYPE "public"."enum_achievements_rule";
  CREATE TYPE "public"."enum_achievements_rule" AS ENUM('manual', 'firstMembers', 'firstArticle', 'verified');
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DEFAULT 'manual'::"public"."enum_achievements_rule";
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DATA TYPE "public"."enum_achievements_rule" USING "rule"::"public"."enum_achievements_rule";`)
}
