-- D1 schema for the knowledge base. Rebuilt from content/ on every publish (see kb/build.mjs).
CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,                       -- structure | disease | topic | reference
  name TEXT NOT NULL, en TEXT, latin TEXT, system TEXT,
  species TEXT,                             -- JSON array
  only_sp TEXT, sex TEXT, kind TEXT, urgency TEXT, ord INTEGER NOT NULL,
  aliases TEXT,                             -- JSON array
  summary TEXT,
  body TEXT NOT NULL,                       -- JSON: the type's remaining fields
  search_text TEXT NOT NULL,                -- normalize()d searchable text, fields separated by \u0001
  review_status TEXT NOT NULL, reviewed_by TEXT, reviewed_at TEXT,
  updated_at TEXT NOT NULL, changed_after_review INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_type ON entries(type, ord);
CREATE TABLE links (a TEXT NOT NULL, b TEXT NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (a, b, kind));
CREATE INDEX links_b ON links(b);
CREATE TABLE systems (id TEXT PRIMARY KEY, name TEXT, en TEXT, latin TEXT, color TEXT, descr TEXT, ord INTEGER);
CREATE TABLE tiers (tier TEXT PRIMARY KEY, name TEXT, descr TEXT);
CREATE TABLE sources (id TEXT PRIMARY KEY, tier TEXT, title TEXT, who TEXT, year INTEGER, journal TEXT, doi TEXT, url TEXT, note TEXT, verified INTEGER, ord INTEGER, cited_by INTEGER);
CREATE TABLE citations (entry_id TEXT NOT NULL, source_id TEXT NOT NULL, pos INTEGER NOT NULL, inline INTEGER NOT NULL, PRIMARY KEY (entry_id, source_id));
CREATE TABLE epi_datasets (id TEXT PRIMARY KEY, source_id TEXT, species TEXT, year INTEGER, n INTEGER, clinics INTEGER, with_disorder INTEGER, sample_note TEXT);
CREATE TABLE epi_rows (dataset_id TEXT, kind TEXT, rank INTEGER, name TEXT, en TEXT, pct REAL, lo REAL, hi REAL, disease_id TEXT);
CREATE TABLE epi_compare (ord INTEGER PRIMARY KEY, name TEXT, dog_pct REAL, cat_pct REAL);
-- Data page: one row per study card (body = the YAML minus id/order), plus the number cards, rank
-- matrix, comparability notes and the note under the dog/cat chart (epi_global keys kpis, ranks, notes, compareNote).
CREATE TABLE epi_studies (id TEXT PRIMARY KEY, ord INTEGER, body TEXT);
CREATE TABLE epi_global (key TEXT PRIMARY KEY, body TEXT);
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
