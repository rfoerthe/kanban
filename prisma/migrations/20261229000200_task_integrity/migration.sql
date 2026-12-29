-- Rebuild the three tables with database-level domain checks.
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'USER' CHECK ("role" IN ('ADMIN', 'USER', 'VIEWER')),
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" SELECT id, firstName, lastName, username, passwordHash, role, createdAt FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

CREATE TABLE "new_Column" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0 CHECK ("position" >= 0),
    "category" TEXT NOT NULL DEFAULT 'TODO' CHECK ("category" IN ('TODO', 'IN_PROGRESS', 'DONE')),
    "boardId" TEXT NOT NULL REFERENCES "Board"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Column" (id, title, position, category, boardId)
    SELECT id, title, ROW_NUMBER() OVER (PARTITION BY boardId ORDER BY position, id) - 1,
        CASE WHEN lower(trim(title)) IN ('done', 'completed', 'erledigt', 'fertig') THEN 'DONE'
             WHEN lower(trim(title)) IN ('in progress', 'in arbeit', 'in bearbeitung') THEN 'IN_PROGRESS'
             ELSE 'TODO' END,
        boardId FROM "Column";
DROP TABLE "Column";
ALTER TABLE "new_Column" RENAME TO "Column";
CREATE UNIQUE INDEX "Column_boardId_position_key" ON "Column"("boardId", "position");

CREATE TABLE "new_Task" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM' CHECK ("priority" IN ('LOW', 'MEDIUM', 'HIGH')),
    "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN', 'DONE', 'CANCELLED')),
    "position" INTEGER NOT NULL DEFAULT 0 CHECK ("position" >= 0),
    "columnId" TEXT REFERENCES "Column"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "assigneeId" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
    "dueDate" DATETIME,
    "completedAt" DATETIME,
    "createdById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "updatedById" TEXT REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CHECK ("columnId" IS NOT NULL OR "position" = 0),
    CHECK ("columnId" IS NULL OR "status" <> 'CANCELLED'),
    CHECK (("status" = 'DONE') = ("completedAt" IS NOT NULL))
);
WITH normalized AS (
    SELECT t.*,
      CASE WHEN c.category = 'DONE' THEN 'DONE'
           WHEN c.id IS NOT NULL THEN 'OPEN'
           WHEN t.status IN ('NEW', 'PLANNED') THEN 'OPEN'
           WHEN t.status = 'REVOKED' THEN 'CANCELLED'
           ELSE t.status END AS lifecycle,
      CASE WHEN t.columnId IS NULL THEN 0
           ELSE ROW_NUMBER() OVER (PARTITION BY t.columnId ORDER BY t.position, t.id) - 1 END AS rank
    FROM "Task" t LEFT JOIN "Column" c ON t.columnId = c.id
)
INSERT INTO "new_Task" (id, title, description, priority, status, position, columnId, assigneeId, createdAt, updatedAt, completedAt)
    SELECT id, title, description, priority, lifecycle, rank, columnId, assigneeId, createdAt, updatedAt,
           CASE WHEN lifecycle = 'DONE' THEN updatedAt END FROM normalized;
DROP TABLE "Task";
ALTER TABLE "new_Task" RENAME TO "Task";
CREATE UNIQUE INDEX "Task_columnId_position_key" ON "Task"("columnId", "position");
CREATE INDEX "Task_createdAt_id_idx" ON "Task"("createdAt", "id");
CREATE INDEX "Task_assigneeId_idx" ON "Task"("assigneeId");
CREATE INDEX "Task_status_idx" ON "Task"("status");
