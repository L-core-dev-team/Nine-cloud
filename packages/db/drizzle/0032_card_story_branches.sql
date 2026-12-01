ALTER TABLE card_import.sessions
  ADD COLUMN fork_source uuid,
  ADD COLUMN fork_revision integer CHECK (fork_revision BETWEEN 0 AND 1000),
  ADD COLUMN fork_title text,
  ADD COLUMN inherited_volume uuid,
  ADD COLUMN backup_digest text CHECK (backup_digest ~ '^[a-f0-9]{64}$'),
  ADD UNIQUE (owner_id, backup_digest),
  ADD CHECK ((fork_source IS NULL) = (fork_revision IS NULL)),
  ADD CHECK (previous_id IS NULL OR fork_source IS NULL),
  ADD FOREIGN KEY (owner_id,fork_source) REFERENCES card_import.sessions(owner_id,id) DEFERRABLE INITIALLY DEFERRED,
  ADD FOREIGN KEY (owner_id,inherited_volume) REFERENCES card_import.sessions(owner_id,id) DEFERRABLE INITIALLY DEFERRED;
