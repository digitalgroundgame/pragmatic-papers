import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_card_pieces_availability" AS ENUM('unreleased', 'open', 'reward', 'sale');
  CREATE TABLE "reader_cards" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"design" jsonb NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "card_pieces" ADD COLUMN "availability" "enum_card_pieces_availability" DEFAULT 'unreleased';
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "reader_cards_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "experiments_card_designer" boolean DEFAULT false;
  ALTER TABLE "reader_cards" ADD CONSTRAINT "reader_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "reader_cards_user_idx" ON "reader_cards" USING btree ("user_id");
  CREATE INDEX "reader_cards_updated_at_idx" ON "reader_cards" USING btree ("updated_at");
  CREATE INDEX "reader_cards_created_at_idx" ON "reader_cards" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_reader_cards_fk" FOREIGN KEY ("reader_cards_id") REFERENCES "public"."reader_cards"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "card_pieces_availability_idx" ON "card_pieces" USING btree ("availability");
  CREATE INDEX "payload_locked_documents_rels_reader_cards_id_idx" ON "payload_locked_documents_rels" USING btree ("reader_cards_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "reader_cards" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "reader_cards" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_reader_cards_fk";
  
  DROP INDEX "card_pieces_availability_idx";
  DROP INDEX "payload_locked_documents_rels_reader_cards_id_idx";
  ALTER TABLE "card_pieces" DROP COLUMN "availability";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "reader_cards_id";
  ALTER TABLE "site_settings" DROP COLUMN "experiments_card_designer";
  DROP TYPE "public"."enum_card_pieces_availability";`)
}
