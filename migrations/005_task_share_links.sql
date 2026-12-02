-- Revocable, hashed bearer links. A link grants only its assignee's status/priority view.
CREATE TABLE task_share_links(id TEXT PRIMARY KEY,person TEXT NOT NULL CHECK(person='Ms. Tay'),created_by TEXT NOT NULL,created_at INTEGER NOT NULL,revoked_at INTEGER);
CREATE UNIQUE INDEX one_active_task_share ON task_share_links(person) WHERE revoked_at IS NULL;
