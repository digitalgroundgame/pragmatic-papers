import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_special_cards" AS ENUM('postmarked', 'gilt', 'embossed');
  CREATE TABLE "users_special_cards" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_users_special_cards",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  ALTER TABLE "users_special_cards" ADD CONSTRAINT "users_special_cards_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "users_special_cards_order_idx" ON "users_special_cards" USING btree ("order");
  CREATE INDEX "users_special_cards_parent_idx" ON "users_special_cards" USING btree ("parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "users_special_cards" CASCADE;
  DROP TYPE "public"."enum_users_special_cards";`)
}
