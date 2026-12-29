CREATE TABLE "new_TaskHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "actorName" TEXT NOT NULL,
    "eventType" TEXT NOT NULL CHECK ("eventType" IN (
        'CREATED', 'TITLE_CHANGED', 'DESCRIPTION_CHANGED', 'PRIORITY_CHANGED', 'STATUS_CHANGED',
        'ASSIGNEE_CHANGED', 'DUE_DATE_CHANGED', 'MOVED', 'BOARD_ASSIGNED', 'BOARD_REMOVED', 'LEGACY'
    )),
    "oldValue" JSONB,
    "newValue" JSONB,
    "legacyType" TEXT,
    "legacyDetail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- A historical username may have been reassigned. Do not invent actor IDs.
INSERT INTO "new_TaskHistory" (id, taskId, actorName, eventType, legacyType, legacyDetail, createdAt)
    SELECT id, taskId, username, CASE changeType
        WHEN 'Task created' THEN 'CREATED'
        WHEN 'Title changed' THEN 'TITLE_CHANGED'
        WHEN 'Description changed' THEN 'DESCRIPTION_CHANGED'
        WHEN 'Priority changed' THEN 'PRIORITY_CHANGED'
        WHEN 'Status changed' THEN 'STATUS_CHANGED'
        WHEN 'Assignee set' THEN 'ASSIGNEE_CHANGED'
        WHEN 'Assignee changed' THEN 'ASSIGNEE_CHANGED'
        WHEN 'Assignee removed' THEN 'ASSIGNEE_CHANGED'
        WHEN 'Task moved' THEN 'MOVED'
        WHEN 'Assigned to board' THEN 'BOARD_ASSIGNED'
        WHEN 'Removed from board' THEN 'BOARD_REMOVED'
        ELSE 'LEGACY' END, changeType, detail, createdAt
    FROM "TaskHistory";
DROP TABLE "TaskHistory";
ALTER TABLE "new_TaskHistory" RENAME TO "TaskHistory";
CREATE INDEX "TaskHistory_taskId_createdAt_id_idx" ON "TaskHistory"("taskId", "createdAt", "id");
CREATE INDEX "TaskHistory_actorId_idx" ON "TaskHistory"("actorId");
