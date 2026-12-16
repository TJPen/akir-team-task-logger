-- Preserve existing tasks and attribution. Safe to run again.
DELETE FROM sessions WHERE person='Felicia';
DELETE FROM subscriptions WHERE person='Felicia';
DELETE FROM user_preferences WHERE person='Felicia';
UPDATE digest_jobs SET state='cancelled' WHERE person='Felicia' AND state='pending';
UPDATE jobs SET state='cancelled' WHERE state='pending' AND task_id IN (SELECT id FROM tasks WHERE assignee='Felicia');
UPDATE recurring_series SET active=0, revision=revision+1 WHERE active=1 AND (json_extract(template,'$.assignee')='Felicia' OR current_task_id IN (SELECT id FROM tasks WHERE assignee='Felicia'));
