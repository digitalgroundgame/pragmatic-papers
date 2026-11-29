import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_topics_blocks_panel_source" AS ENUM('mostRead', 'latestVolume', 'topics', 'relatedTopics', 'contributors', 'searchTips', 'newsletter');
  CREATE TABLE "topics_blocks_panel" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"source" "enum_topics_blocks_panel_source" DEFAULT 'mostRead' NOT NULL,
  	"title" varchar,
  	"block_name" varchar
  );
  
  ALTER TABLE "topics_blocks_panel" ADD CONSTRAINT "topics_blocks_panel_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "topics_blocks_panel_order_idx" ON "topics_blocks_panel" USING btree ("_order");
  CREATE INDEX "topics_blocks_panel_parent_id_idx" ON "topics_blocks_panel" USING btree ("_parent_id");
  CREATE INDEX "topics_blocks_panel_path_idx" ON "topics_blocks_panel" USING btree ("_path");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "topics_blocks_panel" CASCADE;
  DROP TYPE "public"."enum_topics_blocks_panel_source";`)
}
