import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_owned_pieces_source" AS ENUM('given', 'earned', 'bought');
  CREATE TABLE "owned_pieces" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer NOT NULL,
  	"piece_id" integer NOT NULL,
  	"note" varchar,
  	"source" "enum_owned_pieces_source" DEFAULT 'given' NOT NULL,
  	"achievement_id" integer,
  	"given_at" timestamp(3) with time zone,
  	"given_by_id" integer,
  	"revoked" boolean DEFAULT false,
  	"revoked_reason" varchar,
  	"revoked_at" timestamp(3) with time zone,
  	"revoked_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "owned_pieces_id" integer;
  ALTER TABLE "owned_pieces" ADD CONSTRAINT "owned_pieces_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "owned_pieces" ADD CONSTRAINT "owned_pieces_piece_id_card_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."card_pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "owned_pieces" ADD CONSTRAINT "owned_pieces_achievement_id_achievements_id_fk" FOREIGN KEY ("achievement_id") REFERENCES "public"."achievements"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "owned_pieces" ADD CONSTRAINT "owned_pieces_given_by_id_users_id_fk" FOREIGN KEY ("given_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "owned_pieces" ADD CONSTRAINT "owned_pieces_revoked_by_id_users_id_fk" FOREIGN KEY ("revoked_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "owned_pieces_user_idx" ON "owned_pieces" USING btree ("user_id");
  CREATE INDEX "owned_pieces_piece_idx" ON "owned_pieces" USING btree ("piece_id");
  CREATE INDEX "owned_pieces_achievement_idx" ON "owned_pieces" USING btree ("achievement_id");
  CREATE INDEX "owned_pieces_given_by_idx" ON "owned_pieces" USING btree ("given_by_id");
  CREATE INDEX "owned_pieces_revoked_by_idx" ON "owned_pieces" USING btree ("revoked_by_id");
  CREATE INDEX "owned_pieces_updated_at_idx" ON "owned_pieces" USING btree ("updated_at");
  CREATE INDEX "owned_pieces_created_at_idx" ON "owned_pieces" USING btree ("created_at");
  CREATE UNIQUE INDEX "user_piece_achievement_idx" ON "owned_pieces" USING btree ("user_id","piece_id","achievement_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_owned_pieces_fk" FOREIGN KEY ("owned_pieces_id") REFERENCES "public"."owned_pieces"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_owned_pieces_id_idx" ON "payload_locked_documents_rels" USING btree ("owned_pieces_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "owned_pieces" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "owned_pieces" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_owned_pieces_fk";
  
  DROP INDEX "payload_locked_documents_rels_owned_pieces_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "owned_pieces_id";
  DROP TYPE "public"."enum_owned_pieces_source";`)
}
