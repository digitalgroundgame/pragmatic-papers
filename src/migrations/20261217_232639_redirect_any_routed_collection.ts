import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "redirects_rels" ADD COLUMN "topics_id" integer;
  ALTER TABLE "redirects_rels" ADD COLUMN "interactives_id" integer;
  ALTER TABLE "redirects_rels" ADD COLUMN "docs_id" integer;
  ALTER TABLE "redirects_rels" ADD CONSTRAINT "redirects_rels_topics_fk" FOREIGN KEY ("topics_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "redirects_rels" ADD CONSTRAINT "redirects_rels_interactives_fk" FOREIGN KEY ("interactives_id") REFERENCES "public"."interactives"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "redirects_rels" ADD CONSTRAINT "redirects_rels_docs_fk" FOREIGN KEY ("docs_id") REFERENCES "public"."docs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "redirects_rels_topics_id_idx" ON "redirects_rels" USING btree ("topics_id");
  CREATE INDEX "redirects_rels_interactives_id_idx" ON "redirects_rels" USING btree ("interactives_id");
  CREATE INDEX "redirects_rels_docs_id_idx" ON "redirects_rels" USING btree ("docs_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "redirects_rels" DROP CONSTRAINT "redirects_rels_topics_fk";
  
  ALTER TABLE "redirects_rels" DROP CONSTRAINT "redirects_rels_interactives_fk";
  
  ALTER TABLE "redirects_rels" DROP CONSTRAINT "redirects_rels_docs_fk";
  
  DROP INDEX "redirects_rels_topics_id_idx";
  DROP INDEX "redirects_rels_interactives_id_idx";
  DROP INDEX "redirects_rels_docs_id_idx";
  ALTER TABLE "redirects_rels" DROP COLUMN "topics_id";
  ALTER TABLE "redirects_rels" DROP COLUMN "interactives_id";
  ALTER TABLE "redirects_rels" DROP COLUMN "docs_id";`)
}
