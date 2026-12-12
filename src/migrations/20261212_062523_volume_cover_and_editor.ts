import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "volumes" ADD COLUMN "editor_in_chief_id" integer;
  ALTER TABLE "volumes" ADD COLUMN "cover_id" integer;
  ALTER TABLE "_volumes_v" ADD COLUMN "version_editor_in_chief_id" integer;
  ALTER TABLE "_volumes_v" ADD COLUMN "version_cover_id" integer;
  ALTER TABLE "volumes" ADD CONSTRAINT "volumes_editor_in_chief_id_users_id_fk" FOREIGN KEY ("editor_in_chief_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "volumes" ADD CONSTRAINT "volumes_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_volumes_v" ADD CONSTRAINT "_volumes_v_version_editor_in_chief_id_users_id_fk" FOREIGN KEY ("version_editor_in_chief_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_volumes_v" ADD CONSTRAINT "_volumes_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "volumes_editor_in_chief_idx" ON "volumes" USING btree ("editor_in_chief_id");
  CREATE INDEX "volumes_cover_idx" ON "volumes" USING btree ("cover_id");
  CREATE INDEX "_volumes_v_version_version_editor_in_chief_idx" ON "_volumes_v" USING btree ("version_editor_in_chief_id");
  CREATE INDEX "_volumes_v_version_version_cover_idx" ON "_volumes_v" USING btree ("version_cover_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "volumes" DROP CONSTRAINT "volumes_editor_in_chief_id_users_id_fk";
  
  ALTER TABLE "volumes" DROP CONSTRAINT "volumes_cover_id_media_id_fk";
  
  ALTER TABLE "_volumes_v" DROP CONSTRAINT "_volumes_v_version_editor_in_chief_id_users_id_fk";
  
  ALTER TABLE "_volumes_v" DROP CONSTRAINT "_volumes_v_version_cover_id_media_id_fk";
  
  DROP INDEX "volumes_editor_in_chief_idx";
  DROP INDEX "volumes_cover_idx";
  DROP INDEX "_volumes_v_version_version_editor_in_chief_idx";
  DROP INDEX "_volumes_v_version_version_cover_idx";
  ALTER TABLE "volumes" DROP COLUMN "editor_in_chief_id";
  ALTER TABLE "volumes" DROP COLUMN "cover_id";
  ALTER TABLE "_volumes_v" DROP COLUMN "version_editor_in_chief_id";
  ALTER TABLE "_volumes_v" DROP COLUMN "version_cover_id";`)
}
