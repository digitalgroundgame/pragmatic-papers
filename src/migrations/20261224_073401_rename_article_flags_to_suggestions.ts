import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres"

// Renames, where the generated migration would drop the tables and create new ones.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_article_flags_messages_kind" RENAME TO "enum_suggestions_messages_kind";
  ALTER TYPE "public"."enum_article_flags_reasons" RENAME TO "enum_suggestions_reasons";
  ALTER TYPE "public"."enum_article_flags_status" RENAME TO "enum_suggestions_status";
  ALTER TYPE "public"."enum_article_flags_waiting_on" RENAME TO "enum_suggestions_waiting_on";
  ALTER TABLE "article_flags" RENAME TO "suggestions";
  ALTER TABLE "article_flags_messages" RENAME TO "suggestions_messages";
  ALTER TABLE "article_flags_reasons" RENAME TO "suggestions_reasons";
  ALTER SEQUENCE "article_flags_id_seq" RENAME TO "suggestions_id_seq";
  ALTER SEQUENCE "article_flags_reasons_id_seq" RENAME TO "suggestions_reasons_id_seq";
  ALTER TABLE "suggestions" RENAME COLUMN "flagged_by_id" TO "suggested_by_id";
  ALTER TABLE "suggestions" RENAME CONSTRAINT "article_flags_pkey" TO "suggestions_pkey";
  ALTER TABLE "suggestions" RENAME CONSTRAINT "article_flags_article_id_articles_id_fk" TO "suggestions_article_id_articles_id_fk";
  ALTER TABLE "suggestions" RENAME CONSTRAINT "article_flags_flagged_by_id_users_id_fk" TO "suggestions_suggested_by_id_users_id_fk";
  ALTER TABLE "suggestions" RENAME CONSTRAINT "article_flags_fixed_by_id_users_id_fk" TO "suggestions_fixed_by_id_users_id_fk";
  ALTER TABLE "suggestions_messages" RENAME CONSTRAINT "article_flags_messages_pkey" TO "suggestions_messages_pkey";
  ALTER TABLE "suggestions_messages" RENAME CONSTRAINT "article_flags_messages_by_id_users_id_fk" TO "suggestions_messages_by_id_users_id_fk";
  ALTER TABLE "suggestions_messages" RENAME CONSTRAINT "article_flags_messages_parent_id_fk" TO "suggestions_messages_parent_id_fk";
  ALTER TABLE "suggestions_reasons" RENAME CONSTRAINT "article_flags_reasons_pkey" TO "suggestions_reasons_pkey";
  ALTER TABLE "suggestions_reasons" RENAME CONSTRAINT "article_flags_reasons_parent_fk" TO "suggestions_reasons_parent_fk";
  ALTER TABLE "payload_locked_documents_rels" RENAME COLUMN "article_flags_id" TO "suggestions_id";
  ALTER TABLE "payload_locked_documents_rels" RENAME CONSTRAINT "payload_locked_documents_rels_article_flags_fk" TO "payload_locked_documents_rels_suggestions_fk";
  ALTER TABLE "site_settings" RENAME COLUMN "experiments_article_flags" TO "experiments_suggestions";
  ALTER INDEX "article_flags_article_idx" RENAME TO "suggestions_article_idx";
  ALTER INDEX "article_flags_status_idx" RENAME TO "suggestions_status_idx";
  ALTER INDEX "article_flags_flagged_by_idx" RENAME TO "suggestions_suggested_by_idx";
  ALTER INDEX "article_flags_fixed_by_idx" RENAME TO "suggestions_fixed_by_idx";
  ALTER INDEX "article_flags_updated_at_idx" RENAME TO "suggestions_updated_at_idx";
  ALTER INDEX "article_flags_created_at_idx" RENAME TO "suggestions_created_at_idx";
  ALTER INDEX "article_flags_messages_order_idx" RENAME TO "suggestions_messages_order_idx";
  ALTER INDEX "article_flags_messages_parent_id_idx" RENAME TO "suggestions_messages_parent_id_idx";
  ALTER INDEX "article_flags_messages_by_idx" RENAME TO "suggestions_messages_by_idx";
  ALTER INDEX "article_flags_reasons_order_idx" RENAME TO "suggestions_reasons_order_idx";
  ALTER INDEX "article_flags_reasons_parent_idx" RENAME TO "suggestions_reasons_parent_idx";
  ALTER INDEX "payload_locked_documents_rels_article_flags_id_idx" RENAME TO "payload_locked_documents_rels_suggestions_id_idx";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_suggestions_messages_kind" RENAME TO "enum_article_flags_messages_kind";
  ALTER TYPE "public"."enum_suggestions_reasons" RENAME TO "enum_article_flags_reasons";
  ALTER TYPE "public"."enum_suggestions_status" RENAME TO "enum_article_flags_status";
  ALTER TYPE "public"."enum_suggestions_waiting_on" RENAME TO "enum_article_flags_waiting_on";
  ALTER TABLE "suggestions" RENAME TO "article_flags";
  ALTER TABLE "suggestions_messages" RENAME TO "article_flags_messages";
  ALTER TABLE "suggestions_reasons" RENAME TO "article_flags_reasons";
  ALTER SEQUENCE "suggestions_id_seq" RENAME TO "article_flags_id_seq";
  ALTER SEQUENCE "suggestions_reasons_id_seq" RENAME TO "article_flags_reasons_id_seq";
  ALTER TABLE "article_flags" RENAME COLUMN "suggested_by_id" TO "flagged_by_id";
  ALTER TABLE "article_flags" RENAME CONSTRAINT "suggestions_pkey" TO "article_flags_pkey";
  ALTER TABLE "article_flags" RENAME CONSTRAINT "suggestions_article_id_articles_id_fk" TO "article_flags_article_id_articles_id_fk";
  ALTER TABLE "article_flags" RENAME CONSTRAINT "suggestions_suggested_by_id_users_id_fk" TO "article_flags_flagged_by_id_users_id_fk";
  ALTER TABLE "article_flags" RENAME CONSTRAINT "suggestions_fixed_by_id_users_id_fk" TO "article_flags_fixed_by_id_users_id_fk";
  ALTER TABLE "article_flags_messages" RENAME CONSTRAINT "suggestions_messages_pkey" TO "article_flags_messages_pkey";
  ALTER TABLE "article_flags_messages" RENAME CONSTRAINT "suggestions_messages_by_id_users_id_fk" TO "article_flags_messages_by_id_users_id_fk";
  ALTER TABLE "article_flags_messages" RENAME CONSTRAINT "suggestions_messages_parent_id_fk" TO "article_flags_messages_parent_id_fk";
  ALTER TABLE "article_flags_reasons" RENAME CONSTRAINT "suggestions_reasons_pkey" TO "article_flags_reasons_pkey";
  ALTER TABLE "article_flags_reasons" RENAME CONSTRAINT "suggestions_reasons_parent_fk" TO "article_flags_reasons_parent_fk";
  ALTER TABLE "payload_locked_documents_rels" RENAME COLUMN "suggestions_id" TO "article_flags_id";
  ALTER TABLE "payload_locked_documents_rels" RENAME CONSTRAINT "payload_locked_documents_rels_suggestions_fk" TO "payload_locked_documents_rels_article_flags_fk";
  ALTER TABLE "site_settings" RENAME COLUMN "experiments_suggestions" TO "experiments_article_flags";
  ALTER INDEX "suggestions_article_idx" RENAME TO "article_flags_article_idx";
  ALTER INDEX "suggestions_status_idx" RENAME TO "article_flags_status_idx";
  ALTER INDEX "suggestions_suggested_by_idx" RENAME TO "article_flags_flagged_by_idx";
  ALTER INDEX "suggestions_fixed_by_idx" RENAME TO "article_flags_fixed_by_idx";
  ALTER INDEX "suggestions_updated_at_idx" RENAME TO "article_flags_updated_at_idx";
  ALTER INDEX "suggestions_created_at_idx" RENAME TO "article_flags_created_at_idx";
  ALTER INDEX "suggestions_messages_order_idx" RENAME TO "article_flags_messages_order_idx";
  ALTER INDEX "suggestions_messages_parent_id_idx" RENAME TO "article_flags_messages_parent_id_idx";
  ALTER INDEX "suggestions_messages_by_idx" RENAME TO "article_flags_messages_by_idx";
  ALTER INDEX "suggestions_reasons_order_idx" RENAME TO "article_flags_reasons_order_idx";
  ALTER INDEX "suggestions_reasons_parent_idx" RENAME TO "article_flags_reasons_parent_idx";
  ALTER INDEX "payload_locked_documents_rels_suggestions_id_idx" RENAME TO "payload_locked_documents_rels_article_flags_id_idx";`)
}
