-- ARIS — the official's gender, kept in the register. Other federation systems (NAFCORA) require it on a person; the demo seed
-- always knew it but never stored it. Nullable: an unknown value stays unknown, nothing is guessed.
ALTER TABLE officials ADD COLUMN gender TEXT CHECK (gender IS NULL OR gender IN ('male', 'female'));
