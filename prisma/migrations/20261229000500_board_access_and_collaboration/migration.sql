ALTER TABLE "Board" ADD COLUMN "visibility" TEXT NOT NULL DEFAULT 'TEAM' CHECK ("visibility" IN ('TEAM', 'RESTRICTED'));
ALTER TABLE "Board" ADD COLUMN "accessVersion" INTEGER NOT NULL DEFAULT 1 CHECK ("accessVersion" > 0);
CREATE TABLE "BoardMember" (
    "boardId" TEXT NOT NULL REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "role" TEXT NOT NULL CHECK ("role" IN ('VIEWER', 'EDITOR')),
    PRIMARY KEY ("boardId", "userId")
);
CREATE INDEX "BoardMember_userId_idx" ON "BoardMember"("userId");

-- Archived cards keep their column and permissions but have no active rank.
CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM' CHECK ("priority" IN ('LOW', 'MEDIUM', 'HIGH')),
    "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN', 'DONE', 'CANCELLED')),
    "position" INTEGER DEFAULT 0 CHECK ("position" >= 0),
    "archivedAt" DATETIME,
    "adminOnly" BOOLEAN NOT NULL DEFAULT false CHECK ("adminOnly" IN (0,1)),
    "columnId" TEXT REFERENCES "Column"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "assigneeId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
    "dueDate" DATETIME,
    "completedAt" DATETIME,
    "createdById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "updatedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CHECK (("archivedAt" IS NULL) = ("position" IS NOT NULL)),
    CHECK ("adminOnly" = 0 OR "columnId" IS NULL),
    CHECK ("columnId" IS NOT NULL OR "position" IS NULL OR "position" = 0),
    CHECK ("columnId" IS NULL OR "status" <> 'CANCELLED'),
    CHECK (("status" = 'DONE') = ("completedAt" IS NOT NULL))
);
INSERT INTO "new_Task" (id,title,description,priority,status,position,columnId,assigneeId,version,dueDate,completedAt,createdById,updatedById,createdAt,updatedAt)
    SELECT id,title,description,priority,status,position,columnId,assigneeId,version,dueDate,completedAt,createdById,updatedById,createdAt,updatedAt FROM "Task";
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE UNIQUE INDEX "Task_columnId_position_key" ON "Task"("columnId", "position");
CREATE INDEX "Task_archivedAt_createdAt_id_idx" ON "Task"("archivedAt", "createdAt", "id");
CREATE INDEX "Task_assigneeId_idx" ON "Task"("assigneeId");
CREATE INDEX "Task_status_idx" ON "Task"("status");

CREATE TABLE "new_TaskHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "actorName" TEXT NOT NULL,
    "eventType" TEXT NOT NULL CHECK ("eventType" IN (
        'CREATED', 'TITLE_CHANGED', 'DESCRIPTION_CHANGED', 'PRIORITY_CHANGED', 'STATUS_CHANGED',
        'ASSIGNEE_CHANGED', 'DUE_DATE_CHANGED', 'MOVED', 'BOARD_ASSIGNED', 'BOARD_REMOVED',
        'ARCHIVED', 'RESTORED', 'COMMENT_ADDED', 'COMMENT_EDITED', 'COMMENT_DELETED',
        'LABEL_ADDED', 'LABEL_REMOVED', 'LEGACY'
    )),
    "oldValue" JSONB,
    "newValue" JSONB,
    "legacyType" TEXT,
    "legacyDetail" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_TaskHistory" (id,taskId,actorId,actorName,eventType,oldValue,newValue,legacyType,legacyDetail,createdAt)
    SELECT id,taskId,actorId,actorName,eventType,oldValue,newValue,legacyType,legacyDetail,createdAt FROM "TaskHistory";
DROP TABLE "TaskHistory";
ALTER TABLE "new_TaskHistory" RENAME TO "TaskHistory";
CREATE INDEX "TaskHistory_taskId_createdAt_id_idx" ON "TaskHistory"("taskId", "createdAt", "id");
CREATE INDEX "TaskHistory_actorId_idx" ON "TaskHistory"("actorId");

CREATE TABLE "TaskComment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "authorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL CHECK (length(trim("body")) BETWEEN 1 AND 5000),
    "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE INDEX "TaskComment_taskId_createdAt_id_idx" ON "TaskComment"("taskId", "createdAt", "id");
CREATE INDEX "TaskComment_authorId_idx" ON "TaskComment"("authorId");

CREATE TABLE "Label" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL CHECK (length(trim("name")) BETWEEN 1 AND 32),
    "nameKey" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "color" TEXT NOT NULL CHECK ("color" IN ('SLATE', 'BLUE', 'GREEN', 'AMBER', 'ROSE', 'VIOLET'))
);
CREATE UNIQUE INDEX "Label_scope_nameKey_key" ON "Label"("scope", "nameKey");
CREATE TABLE "TaskLabel" (
    "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "labelId" TEXT NOT NULL REFERENCES "Label"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY ("taskId", "labelId")
);
CREATE INDEX "TaskLabel_labelId_idx" ON "TaskLabel"("labelId");
