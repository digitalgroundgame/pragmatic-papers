import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_users_special_cards" ADD VALUE 'blueprint';
  ALTER TYPE "public"."enum_users_special_cards" ADD VALUE 'telegram';
  ALTER TYPE "public"."enum_users_special_cards" ADD VALUE 'marbled';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users_special_cards" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum_users_special_cards";
  CREATE TYPE "public"."enum_users_special_cards" AS ENUM('postmarked', 'gilt', 'embossed');
  ALTER TABLE "users_special_cards" ALTER COLUMN "value" SET DATA TYPE "public"."enum_users_special_cards" USING "value"::"public"."enum_users_special_cards";`)
}
