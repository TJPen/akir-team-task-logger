-- For older databases only. Skip if tasks.category already exists.
ALTER TABLE tasks ADD COLUMN category TEXT NOT NULL DEFAULT 'task' CHECK(category IN ('task','reminder'));
