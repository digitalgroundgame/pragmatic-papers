import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_card_pieces_kind" AS ENUM('paper', 'trim', 'corners', 'perforation', 'mark', 'wear', 'part');
  CREATE TYPE "public"."enum_card_pieces_tone" AS ENUM('light', 'dark');
  CREATE TYPE "public"."enum_card_pieces_finish" AS ENUM('ink', 'foil', 'embossed', 'postage', 'stuck', 'wax');
  CREATE TABLE "card_pieces" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"key" varchar NOT NULL,
  	"kind" "enum_card_pieces_kind" DEFAULT 'mark' NOT NULL,
  	"tone" "enum_card_pieces_tone",
  	"tile_size" numeric,
  	"text_color" varchar,
  	"muted_color" varchar,
  	"porous" boolean DEFAULT true,
  	"punched" boolean DEFAULT false,
  	"finish" "enum_card_pieces_finish",
  	"size" numeric,
  	"tilt" numeric DEFAULT 0,
  	"totals_color" varchar,
  	"pale_brightness" numeric,
  	"pale_saturation" numeric,
  	"layer" numeric,
  	"tall_picture_id" integer,
  	"edge_id" integer,
  	"tall_edge_id" integer,
  	"perforation_id" integer,
  	"tall_perforation_id" integer,
  	"wears_with_corners" boolean DEFAULT true,
  	"prefix" varchar DEFAULT 'card-pieces',
  	"_objectkey" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "card_pieces_id" integer;
  ALTER TABLE "card_pieces" ADD CONSTRAINT "card_pieces_tall_picture_id_card_pieces_id_fk" FOREIGN KEY ("tall_picture_id") REFERENCES "public"."card_pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "card_pieces" ADD CONSTRAINT "card_pieces_edge_id_card_pieces_id_fk" FOREIGN KEY ("edge_id") REFERENCES "public"."card_pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "card_pieces" ADD CONSTRAINT "card_pieces_tall_edge_id_card_pieces_id_fk" FOREIGN KEY ("tall_edge_id") REFERENCES "public"."card_pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "card_pieces" ADD CONSTRAINT "card_pieces_perforation_id_card_pieces_id_fk" FOREIGN KEY ("perforation_id") REFERENCES "public"."card_pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "card_pieces" ADD CONSTRAINT "card_pieces_tall_perforation_id_card_pieces_id_fk" FOREIGN KEY ("tall_perforation_id") REFERENCES "public"."card_pieces"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "card_pieces_key_idx" ON "card_pieces" USING btree ("key");
  CREATE INDEX "card_pieces_kind_idx" ON "card_pieces" USING btree ("kind");
  CREATE INDEX "card_pieces_tall_picture_idx" ON "card_pieces" USING btree ("tall_picture_id");
  CREATE INDEX "card_pieces_edge_idx" ON "card_pieces" USING btree ("edge_id");
  CREATE INDEX "card_pieces_tall_edge_idx" ON "card_pieces" USING btree ("tall_edge_id");
  CREATE INDEX "card_pieces_perforation_idx" ON "card_pieces" USING btree ("perforation_id");
  CREATE INDEX "card_pieces_tall_perforation_idx" ON "card_pieces" USING btree ("tall_perforation_id");
  CREATE INDEX "card_pieces_updated_at_idx" ON "card_pieces" USING btree ("updated_at");
  CREATE INDEX "card_pieces_created_at_idx" ON "card_pieces" USING btree ("created_at");
  CREATE UNIQUE INDEX "card_pieces_filename_idx" ON "card_pieces" USING btree ("filename");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_card_pieces_fk" FOREIGN KEY ("card_pieces_id") REFERENCES "public"."card_pieces"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_card_pieces_id_idx" ON "payload_locked_documents_rels" USING btree ("card_pieces_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "card_pieces" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "card_pieces" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_card_pieces_fk";
  
  DROP INDEX "payload_locked_documents_rels_card_pieces_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "card_pieces_id";
  DROP TYPE "public"."enum_card_pieces_kind";
  DROP TYPE "public"."enum_card_pieces_tone";
  DROP TYPE "public"."enum_card_pieces_finish";`)
}
