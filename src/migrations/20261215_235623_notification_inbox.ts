import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "notification_inbox" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"user_id" integer,
  	"type" varchar NOT NULL,
  	"key" varchar NOT NULL,
  	"title" varchar NOT NULL,
  	"summary" varchar,
  	"href" varchar NOT NULL,
  	"date" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "notification_inbox_id" integer;
  ALTER TABLE "notification_inbox" ADD CONSTRAINT "notification_inbox_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "notification_inbox_user_idx" ON "notification_inbox" USING btree ("user_id");
  CREATE INDEX "notification_inbox_type_idx" ON "notification_inbox" USING btree ("type");
  CREATE INDEX "notification_inbox_updated_at_idx" ON "notification_inbox" USING btree ("updated_at");
  CREATE INDEX "notification_inbox_created_at_idx" ON "notification_inbox" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_notification_inbox_fk" FOREIGN KEY ("notification_inbox_id") REFERENCES "public"."notification_inbox"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_notification_inbox_id_idx" ON "payload_locked_documents_rels" USING btree ("notification_inbox_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "notification_inbox" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "notification_inbox" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_notification_inbox_fk";
  
  DROP INDEX "payload_locked_documents_rels_notification_inbox_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "notification_inbox_id";`)
}
