import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_achievements_rule" ADD VALUE 'firstArticle' BEFORE 'verified';
  CREATE TABLE "achievements_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"card_pieces_id" integer
  );
  
  ALTER TABLE "achievements_rels" ADD CONSTRAINT "achievements_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."achievements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "achievements_rels" ADD CONSTRAINT "achievements_rels_card_pieces_fk" FOREIGN KEY ("card_pieces_id") REFERENCES "public"."card_pieces"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "achievements_rels_order_idx" ON "achievements_rels" USING btree ("order");
  CREATE INDEX "achievements_rels_parent_idx" ON "achievements_rels" USING btree ("parent_id");
  CREATE INDEX "achievements_rels_path_idx" ON "achievements_rels" USING btree ("path");
  CREATE INDEX "achievements_rels_card_pieces_id_idx" ON "achievements_rels" USING btree ("card_pieces_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "achievements_rels" CASCADE;
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DATA TYPE text;
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DEFAULT 'manual'::text;
  DROP TYPE "public"."enum_achievements_rule";
  CREATE TYPE "public"."enum_achievements_rule" AS ENUM('manual', 'firstMembers', 'verified');
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DEFAULT 'manual'::"public"."enum_achievements_rule";
  ALTER TABLE "achievements" ALTER COLUMN "rule" SET DATA TYPE "public"."enum_achievements_rule" USING "rule"::"public"."enum_achievements_rule";`)
}
