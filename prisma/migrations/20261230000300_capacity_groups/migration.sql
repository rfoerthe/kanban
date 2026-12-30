ALTER TABLE "Board" ADD COLUMN "wipGroups" JSONB;
-- Keep an explicit order across pagination and append new backlog entries at the end.
WITH ord AS (
 SELECT id, row_number() OVER (PARTITION BY adminOnly ORDER BY createdAt, id) AS rank
 FROM Task WHERE columnId IS NULL AND archivedAt IS NULL AND status = 'OPEN'
)
UPDATE Task SET backlogRank=(SELECT rank FROM ord WHERE ord.id=Task.id) WHERE id IN (SELECT id FROM ord);
