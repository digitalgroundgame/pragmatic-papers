import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_invites_role" AS ENUM('writer', 'narrator', 'editor', 'chief-editor', 'admin');
  CREATE TABLE "invites" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"invitee" varchar NOT NULL,
  	"role" "enum_invites_role" NOT NULL,
  	"email" varchar,
  	"token" varchar,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"revoked" boolean DEFAULT false,
  	"created_by_id" integer,
  	"accepted_by_id" integer,
  	"accepted_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "invites_id" integer;
  ALTER TABLE "plugins" ADD COLUMN "switches_invites" boolean DEFAULT false;
  ALTER TABLE "invites" ADD CONSTRAINT "invites_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "invites" ADD CONSTRAINT "invites_accepted_by_id_users_id_fk" FOREIGN KEY ("accepted_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "invites_token_idx" ON "invites" USING btree ("token");
  CREATE INDEX "invites_created_by_idx" ON "invites" USING btree ("created_by_id");
  CREATE INDEX "invites_accepted_by_idx" ON "invites" USING btree ("accepted_by_id");
  CREATE INDEX "invites_updated_at_idx" ON "invites" USING btree ("updated_at");
  CREATE INDEX "invites_created_at_idx" ON "invites" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_invites_fk" FOREIGN KEY ("invites_id") REFERENCES "public"."invites"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_invites_id_idx" ON "payload_locked_documents_rels" USING btree ("invites_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "invites" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "invites" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_invites_fk";
  
  DROP INDEX "payload_locked_documents_rels_invites_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "invites_id";
  ALTER TABLE "plugins" DROP COLUMN "switches_invites";
  DROP TYPE "public"."enum_invites_role";`)
}
