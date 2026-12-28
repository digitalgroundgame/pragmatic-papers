import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_default_commenting" AS ENUM('open', 'locked', 'off');
  CREATE TABLE "like_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"show_counts" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "articles" ADD COLUMN "allow_likes" boolean DEFAULT true;
  ALTER TABLE "_articles_v" ADD COLUMN "version_allow_likes" boolean DEFAULT true;
  ALTER TABLE "users" ADD COLUMN "default_commenting" "enum_users_default_commenting" DEFAULT 'open';
  ALTER TABLE "users" ADD COLUMN "default_allow_likes" boolean DEFAULT true;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "like_settings" CASCADE;
  ALTER TABLE "articles" DROP COLUMN "allow_likes";
  ALTER TABLE "_articles_v" DROP COLUMN "version_allow_likes";
  ALTER TABLE "users" DROP COLUMN "default_commenting";
  ALTER TABLE "users" DROP COLUMN "default_allow_likes";
  DROP TYPE "public"."enum_users_default_commenting";`)
}
