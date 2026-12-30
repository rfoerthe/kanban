-- Expand the live tables without relaxing their original domain constraints.
ALTER TABLE "Board" ADD COLUMN "wipLimit" INTEGER CHECK ("wipLimit" > 0);
ALTER TABLE "Board" ADD COLUMN "hardLimit" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Board" ADD COLUMN "sleDays" INTEGER CHECK ("sleDays" > 0);
ALTER TABLE "Board" ADD COLUMN "slePercent" INTEGER NOT NULL DEFAULT 85 CHECK ("slePercent" BETWEEN 1 AND 100);
ALTER TABLE "Board" ADD COLUMN "definitionOfDone" TEXT;
ALTER TABLE "Board" ADD COLUMN "archiveDays" INTEGER CHECK ("archiveDays" > 0);
ALTER TABLE "Column" ADD COLUMN "wipLimit" INTEGER CHECK ("wipLimit" > 0);
ALTER TABLE "Column" ADD COLUMN "hardLimit" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Column" ADD COLUMN "entryPolicy" TEXT;
ALTER TABLE "Column" ADD COLUMN "exitPolicy" TEXT;
ALTER TABLE "Column" ADD COLUMN "allowedFrom" JSONB;
ALTER TABLE "Column" ADD COLUMN "requireReady" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Column" ADD COLUMN "waiting" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "startedAt" DATETIME;
ALTER TABLE "Task" ADD COLUMN "plannedAt" DATETIME;
ALTER TABLE "Task" ADD COLUMN "blockedAt" DATETIME;
ALTER TABLE "Task" ADD COLUMN "blockReason" TEXT;
ALTER TABLE "Task" ADD COLUMN "trashedAt" DATETIME CHECK ("trashedAt" IS NULL OR "archivedAt" IS NOT NULL);
ALTER TABLE "Task" ADD COLUMN "backlogRank" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Task" ADD COLUMN "estimate" INTEGER CHECK ("estimate" > 0);
ALTER TABLE "Task" ADD COLUMN "fields" JSONB;
ALTER TABLE "Task" ADD COLUMN "project" TEXT;
ALTER TABLE "Task" ADD COLUMN "repeatDays" INTEGER CHECK ("repeatDays" > 0);
ALTER TABLE "Task" ADD COLUMN "repeatAt" DATETIME;
ALTER TABLE "Task" ADD COLUMN "template" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "Task_repeatAt_idx" ON "Task"("repeatAt");
CREATE INDEX "Task_dueDate_idx" ON "Task"("dueDate");
CREATE INDEX "Task_backlogRank_idx" ON "Task"("backlogRank");

CREATE TABLE "new_BoardMember" (
    "boardId" TEXT NOT NULL REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "role" TEXT NOT NULL CHECK ("role" IN ('VIEWER', 'EDITOR', 'MANAGER')),
    PRIMARY KEY ("boardId", "userId")
);
INSERT INTO "new_BoardMember" SELECT boardId,userId,role FROM "BoardMember";
DROP TABLE "BoardMember";
ALTER TABLE "new_BoardMember" RENAME TO "BoardMember";
CREATE INDEX "BoardMember_userId_idx" ON "BoardMember"("userId");

CREATE TABLE "new_TaskHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "actorId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "actorName" TEXT NOT NULL,
    "eventType" TEXT NOT NULL CHECK ("eventType" IN ('CREATED', 'TITLE_CHANGED', 'DESCRIPTION_CHANGED', 'PRIORITY_CHANGED', 'STATUS_CHANGED', 'ASSIGNEE_CHANGED', 'DUE_DATE_CHANGED', 'MOVED', 'BOARD_ASSIGNED', 'BOARD_REMOVED', 'ARCHIVED', 'RESTORED', 'COMMENT_ADDED', 'COMMENT_EDITED', 'COMMENT_DELETED', 'LABEL_ADDED', 'LABEL_REMOVED', 'BLOCKED', 'UNBLOCKED', 'WORK_STARTED', 'WORK_STOPPED', 'CHECKLIST', 'ATTACHMENT', 'LINK', 'PARTICIPANT', 'DETAILS', 'TIME_LOGGED', 'TRASHED', 'AUTOMATED', 'LEGACY')),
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


-- CreateTable
CREATE TABLE "Ticket" (
    "number" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "taskId" TEXT NOT NULL,
    CONSTRAINT "Ticket_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StageVisit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "boardId" TEXT,
    "columnId" TEXT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "waiting" BOOLEAN NOT NULL DEFAULT false,
    "enteredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" DATETIME,
    "startedAt" DATETIME,
    "finished" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "StageVisit_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BlockPeriod" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "start" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end" DATETIME,
    CONSTRAINT "BlockPeriod_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChecklistItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChecklistItem_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "userId" TEXT,
    "minutes" INTEGER NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkLog_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "content" BLOB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Attachment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TaskLink" (
    "taskId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,

    PRIMARY KEY ("taskId", "targetId", "kind"),
    CONSTRAINT "TaskLink_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskLink_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TaskPerson" (
    "taskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,

    PRIMARY KEY ("taskId", "userId", "kind"),
    CONSTRAINT "TaskPerson_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskPerson_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Notice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" DATETIME,
    "dedupe" TEXT,
    CONSTRAINT "Notice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notice_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Favorite" (
    "userId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,

    PRIMARY KEY ("userId", "boardId"),
    CONSTRAINT "Favorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Favorite_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SavedView" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    CONSTRAINT "SavedView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SavedView_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Automation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "boardId" TEXT NOT NULL,
    "trigger" TEXT NOT NULL,
    "columnId" TEXT,
    "priority" TEXT,
    "action" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "Automation_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BoardTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "config" JSONB NOT NULL
);

-- CreateTable
CREATE TABLE "Team" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "TeamMember" (
    "teamId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    PRIMARY KEY ("teamId", "userId"),
    CONSTRAINT "TeamMember_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TeamMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BoardTeam" (
    "boardId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "role" TEXT NOT NULL,

    PRIMARY KEY ("boardId", "teamId"),
    CONSTRAINT "BoardTeam_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BoardTeam_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invitation_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Identity" (
    "issuer" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    PRIMARY KEY ("issuer", "subject"),
    CONSTRAINT "Identity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ApiToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "writable" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApiToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Integration" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "boardId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    CONSTRAINT "Integration_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Delivery" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "integrationId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Delivery_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Delivery_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Audit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);




-- CreateIndex
CREATE UNIQUE INDEX "Ticket_taskId_key" ON "Ticket"("taskId");

-- CreateIndex
CREATE INDEX "StageVisit_taskId_leftAt_idx" ON "StageVisit"("taskId", "leftAt");

-- CreateIndex
CREATE INDEX "StageVisit_boardId_enteredAt_idx" ON "StageVisit"("boardId", "enteredAt");

-- CreateIndex
CREATE INDEX "BlockPeriod_taskId_end_idx" ON "BlockPeriod"("taskId", "end");

-- CreateIndex
CREATE INDEX "ChecklistItem_taskId_idx" ON "ChecklistItem"("taskId");

-- CreateIndex
CREATE INDEX "WorkLog_taskId_idx" ON "WorkLog"("taskId");

-- CreateIndex
CREATE INDEX "Attachment_taskId_idx" ON "Attachment"("taskId");

-- CreateIndex
CREATE INDEX "TaskLink_targetId_idx" ON "TaskLink"("targetId");

-- CreateIndex
CREATE INDEX "TaskPerson_userId_idx" ON "TaskPerson"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Notice_dedupe_key" ON "Notice"("dedupe");

-- CreateIndex
CREATE INDEX "Notice_userId_readAt_createdAt_idx" ON "Notice"("userId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "Notice_taskId_idx" ON "Notice"("taskId");

-- CreateIndex
CREATE INDEX "SavedView_boardId_userId_idx" ON "SavedView"("boardId", "userId");

-- CreateIndex
CREATE INDEX "Automation_boardId_idx" ON "Automation"("boardId");

-- CreateIndex
CREATE UNIQUE INDEX "Team_title_key" ON "Team"("title");

-- CreateIndex
CREATE INDEX "TeamMember_userId_idx" ON "TeamMember"("userId");

-- CreateIndex
CREATE INDEX "BoardTeam_teamId_idx" ON "BoardTeam"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_tokenHash_key" ON "Invitation"("tokenHash");

-- CreateIndex
CREATE INDEX "Identity_userId_idx" ON "Identity"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash");

-- CreateIndex
CREATE INDEX "ApiToken_userId_idx" ON "ApiToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Integration_boardId_destination_key" ON "Integration"("boardId", "destination");

-- CreateIndex
CREATE INDEX "Delivery_sentAt_nextAttempt_idx" ON "Delivery"("sentAt", "nextAttempt");

-- CreateIndex
CREATE INDEX "Delivery_integrationId_idx" ON "Delivery"("integrationId");

-- CreateIndex
CREATE INDEX "Delivery_taskId_idx" ON "Delivery"("taskId");

-- CreateIndex
CREATE INDEX "Audit_createdAt_idx" ON "Audit"("createdAt");



-- Numbers remain stable across boards. Also cover inserts from older clients.
INSERT INTO "Ticket" ("taskId") SELECT id FROM Task ORDER BY createdAt, id;
CREATE TRIGGER "Task_ticket" AFTER INSERT ON Task BEGIN INSERT INTO Ticket (taskId) VALUES (NEW.id); END;
CREATE UNIQUE INDEX "TaskLink_parent" ON TaskLink(taskId) WHERE kind = 'PARENT';
CREATE UNIQUE INDEX "open_visit" ON StageVisit(taskId) WHERE leftAt IS NULL;
CREATE UNIQUE INDEX "open_block" ON BlockPeriod(taskId) WHERE end IS NULL;
-- Start observing existing work at upgrade. Never infer cycle starts from edit times.
INSERT INTO StageVisit (id,taskId,boardId,columnId,title,category)
 SELECT 'initial-' || t.id,t.id,c.boardId,t.columnId,COALESCE(c.title,'Backlog'),COALESCE(c.category,t.status)
 FROM Task t LEFT JOIN "Column" c ON t.columnId=c.id WHERE t.archivedAt IS NULL;
