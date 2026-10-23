-- FR-5.3/FR-5.4/FR-5.5/FR-6.5/FR-6.8: Phase 3 (Search & Discovery, Content
-- Display) additive schema changes.
--
-- NOTE for the next engineer: this sandbox has never run `prisma migrate
-- dev` against a live Postgres (see docs/implementation-status.md, Phase 1
-- and 2), so there is no `_prisma_migrations` baseline yet. When a real
-- Postgres is first available, run `prisma migrate dev` to generate the
-- baseline for the full schema; this file documents the exact SQL for the
-- parts Prisma's schema DSL cannot express itself (the tsvector trigger) so
-- they are not lost or re-derived incorrectly. If a baseline migration
-- already exists by the time this lands, fold the ALTER/CREATE statements
-- below into a fresh `prisma migrate dev --create-only` diff instead of
-- applying this file verbatim.

-- ---------------------------------------------------------------------------
-- User: FR-6.8 alternate notification email already existed; FR-6.5 opt-in.
-- ---------------------------------------------------------------------------
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "notifyPerItem" BOOLEAN NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- ContentItem: FR-5.3 full-text search column + generated tsvector + GIN index.
-- ---------------------------------------------------------------------------
ALTER TABLE "ContentItem" ADD COLUMN IF NOT EXISTS "searchText" TEXT;
ALTER TABLE "ContentItem" ADD COLUMN IF NOT EXISTS "searchVector" tsvector;

-- Keep searchVector current on every insert/update without the app having to
-- remember to do it (title/summary/sourceOrganisationName weigh higher than
-- the extracted body text, via setweight, so metadata matches rank above
-- buried body-text hits — FR-5.5 relevance ranking).
CREATE OR REPLACE FUNCTION content_item_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW."searchVector" :=
    setweight(to_tsvector('english', coalesce(NEW."title", '')), 'A') ||
    setweight(to_tsvector('english', coalesce(NEW."summary", '')), 'B') ||
    setweight(to_tsvector('english', coalesce(NEW."sourceOrganisationName", '')), 'B') ||
    setweight(to_tsvector('english', coalesce(NEW."searchText", '')), 'C');
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS content_item_search_vector_trigger ON "ContentItem";
CREATE TRIGGER content_item_search_vector_trigger
  BEFORE INSERT OR UPDATE OF "title", "summary", "sourceOrganisationName", "searchText"
  ON "ContentItem"
  FOR EACH ROW
  EXECUTE FUNCTION content_item_search_vector_update();

CREATE INDEX IF NOT EXISTS content_item_search_vector_idx ON "ContentItem" USING GIN ("searchVector");

-- Backfill existing rows once the trigger exists (no-op on an empty table).
UPDATE "ContentItem" SET "title" = "title";

-- ---------------------------------------------------------------------------
-- SearchSynonym (FR-5.4/FR-5.6)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "SearchSynonym" (
  "id" TEXT NOT NULL,
  "term" TEXT NOT NULL,
  "synonyms" TEXT[] NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SearchSynonym_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SearchSynonym_term_key" ON "SearchSynonym"("term");
