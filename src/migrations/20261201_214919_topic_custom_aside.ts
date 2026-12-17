import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "topics_blocks_panel" ALTER COLUMN "source" DROP NOT NULL;
  ALTER TABLE "topics" ADD COLUMN "custom_aside" boolean DEFAULT false;`)
  // A topic that already has panels keeps them: it has customized its aside.
  await db.execute(sql`
   UPDATE "topics" SET "custom_aside" = true
    WHERE EXISTS (SELECT 1 FROM "topics_blocks_panel" p WHERE p."_parent_id" = "topics"."id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "topics_blocks_panel" ALTER COLUMN "source" SET NOT NULL;
  ALTER TABLE "topics" DROP COLUMN "custom_aside";`)
}
