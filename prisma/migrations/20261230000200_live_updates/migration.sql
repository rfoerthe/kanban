-- Invalidate only the affected board, backlog or personal inbox. No task content is streamed.
CREATE TABLE "Pulse" ("scope" TEXT PRIMARY KEY NOT NULL, "revision" INTEGER NOT NULL DEFAULT 0);
CREATE TRIGGER "live_Board_INSERT_NEW" AFTER INSERT ON "Board" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('b:' || NEW.id,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Board_UPDATE_NEW" AFTER UPDATE ON "Board" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('b:' || NEW.id,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Board_DELETE_OLD" AFTER DELETE ON "Board" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('b:' || OLD.id,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Column_INSERT_NEW" AFTER INSERT ON "Column" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('b:' || NEW.boardId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Column_UPDATE_NEW" AFTER UPDATE ON "Column" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('b:' || NEW.boardId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Column_DELETE_OLD" AFTER DELETE ON "Column" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('b:' || OLD.boardId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Notice_INSERT_NEW" AFTER INSERT ON "Notice" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('u:' || NEW.userId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Notice_UPDATE_NEW" AFTER UPDATE ON "Notice" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('u:' || NEW.userId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Notice_DELETE_OLD" AFTER DELETE ON "Notice" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('u:' || OLD.userId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Favorite_INSERT_NEW" AFTER INSERT ON "Favorite" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('u:' || NEW.userId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Favorite_UPDATE_NEW" AFTER UPDATE ON "Favorite" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('u:' || NEW.userId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Favorite_DELETE_OLD" AFTER DELETE ON "Favorite" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ('u:' || OLD.userId,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_SavedView_INSERT_NEW" AFTER INSERT ON "SavedView" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (CASE WHEN NEW.shared THEN 'b:' || NEW.boardId ELSE 'u:' || NEW.userId END,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_SavedView_UPDATE_NEW" AFTER UPDATE ON "SavedView" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (CASE WHEN NEW.shared THEN 'b:' || NEW.boardId ELSE 'u:' || NEW.userId END,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_SavedView_DELETE_OLD" AFTER DELETE ON "SavedView" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (CASE WHEN OLD.shared THEN 'b:' || OLD.boardId ELSE 'u:' || OLD.userId END,1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Task_INSERT_NEW" AFTER INSERT ON "Task" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (COALESCE((SELECT 'b:' || boardId FROM "Column" WHERE id=NEW.columnId), CASE WHEN NEW.adminOnly THEN 'admins' ELSE 'team' END),1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Task_UPDATE_NEW" AFTER UPDATE ON "Task" WHEN NEW.version <> OLD.version BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (COALESCE((SELECT 'b:' || boardId FROM "Column" WHERE id=NEW.columnId), CASE WHEN NEW.adminOnly THEN 'admins' ELSE 'team' END),1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Task_UPDATE_OLD" AFTER UPDATE ON "Task" WHEN OLD.columnId IS NOT NULL AND OLD.columnId IS NOT NEW.columnId BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (COALESCE((SELECT 'b:' || boardId FROM "Column" WHERE id=OLD.columnId), CASE WHEN OLD.adminOnly THEN 'admins' ELSE 'team' END),1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_Task_DELETE_OLD" AFTER DELETE ON "Task" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES (COALESCE((SELECT 'b:' || boardId FROM "Column" WHERE id=OLD.columnId), CASE WHEN OLD.adminOnly THEN 'admins' ELSE 'team' END),1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
CREATE TRIGGER "live_TaskHistory_INSERT_NEW" AFTER INSERT ON "TaskHistory" BEGIN
    INSERT INTO "Pulse" (scope,revision) VALUES ((SELECT COALESCE('b:' || c.boardId,CASE WHEN t.adminOnly THEN 'admins' ELSE 'team' END) FROM Task t LEFT JOIN "Column" c ON t.columnId=c.id WHERE t.id=NEW.taskId),1) ON CONFLICT(scope) DO UPDATE SET revision=revision+1; END;
