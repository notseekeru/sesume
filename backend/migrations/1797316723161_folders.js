export const up = (pgm) => {
    pgm.sql(`
CREATE TABLE IF NOT EXISTS folders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_id UUID REFERENCES folders(id) ON DELETE SET NULL,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS folders_user_idx ON folders (user_id);
CREATE INDEX IF NOT EXISTS folders_parent_idx ON folders (parent_id);
CREATE UNIQUE INDEX IF NOT EXISTS folders_sibling_name_idx ON folders (user_id, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

ALTER TABLE resumes ADD COLUMN IF NOT EXISTS folder_id UUID REFERENCES folders(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS resumes_folder_idx ON resumes (folder_id);
`);
};

export const down = (pgm) => {
    pgm.sql(`
ALTER TABLE resumes DROP COLUMN IF EXISTS folder_id;
DROP INDEX IF EXISTS resumes_folder_idx;
DROP TABLE IF EXISTS folders;
`);
};
