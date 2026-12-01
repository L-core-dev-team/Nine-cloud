ALTER TABLE card_import.sessions
  ADD COLUMN title text NOT NULL DEFAULT '' CHECK (length(title) <= 120),
  ADD COLUMN archived boolean NOT NULL DEFAULT false,
  ADD COLUMN previous_id uuid,
  ADD UNIQUE (owner_id,previous_id),
  ADD FOREIGN KEY (owner_id,previous_id) REFERENCES card_import.sessions(owner_id,id) DEFERRABLE INITIALLY DEFERRED;
