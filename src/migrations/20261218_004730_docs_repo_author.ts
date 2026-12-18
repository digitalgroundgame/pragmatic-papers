import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "docs" ADD COLUMN "author_id" integer;
  ALTER TABLE "docs" ADD COLUMN "synced_from_repo" boolean DEFAULT false;
  ALTER TABLE "docs" ADD COLUMN "written_by" varchar;
  ALTER TABLE "_docs_v" ADD COLUMN "version_author_id" integer;
  ALTER TABLE "_docs_v" ADD COLUMN "version_synced_from_repo" boolean DEFAULT false;
  ALTER TABLE "_docs_v" ADD COLUMN "version_written_by" varchar;
  ALTER TABLE "docs" ADD CONSTRAINT "docs_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_docs_v" ADD CONSTRAINT "_docs_v_version_author_id_users_id_fk" FOREIGN KEY ("version_author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "docs_author_idx" ON "docs" USING btree ("author_id");
  CREATE INDEX "docs_synced_from_repo_idx" ON "docs" USING btree ("synced_from_repo");
  CREATE INDEX "_docs_v_version_version_author_idx" ON "_docs_v" USING btree ("version_author_id");
  CREATE INDEX "_docs_v_version_version_synced_from_repo_idx" ON "_docs_v" USING btree ("version_synced_from_repo");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "docs" DROP CONSTRAINT "docs_author_id_users_id_fk";
  
  ALTER TABLE "_docs_v" DROP CONSTRAINT "_docs_v_version_author_id_users_id_fk";
  
  DROP INDEX "docs_author_idx";
  DROP INDEX "docs_synced_from_repo_idx";
  DROP INDEX "_docs_v_version_version_author_idx";
  DROP INDEX "_docs_v_version_version_synced_from_repo_idx";
  ALTER TABLE "docs" DROP COLUMN "author_id";
  ALTER TABLE "docs" DROP COLUMN "synced_from_repo";
  ALTER TABLE "docs" DROP COLUMN "written_by";
  ALTER TABLE "_docs_v" DROP COLUMN "version_author_id";
  ALTER TABLE "_docs_v" DROP COLUMN "version_synced_from_repo";
  ALTER TABLE "_docs_v" DROP COLUMN "version_written_by";`)
}
