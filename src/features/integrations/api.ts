import "server-only";
import { z } from "zod";
import { digest, userFields } from "@/features/auth/session";
import { prisma } from "@/lib/db/client";
import { idSchema, versionSchema, positionSchema } from "@/lib/validation";
import { boundedBody, privateJson } from "@/lib/http";
import { visibleBoards, visibleTasks } from "@/features/boards/access";
import { addTask, editTask, placeTask } from "@/features/tasks/service";
import { archive, restore } from "@/features/tasks/archive";
import { postComment } from "@/features/tasks/comments";
import { commentSchema, editTaskSchema, taskSchema } from "@/features/tasks/schemas";
import { taskInclude } from "@/features/tasks/projection";
import { columns } from "@/features/boards/projection";
import { WorkflowError } from "@/features/tasks/flow";

const createSchema = taskSchema.extend({
  columnId: idSchema.nullable().default(null),
  priority: taskSchema.shape.priority.default("MEDIUM"),
  description: taskSchema.shape.description.default(null),
  assigneeId: taskSchema.shape.assigneeId.default(null),
});
const versioned = z.strictObject({ version: versionSchema });
const update = versioned.extend({ patch: editTaskSchema });
const move = versioned.extend({ columnId: idSchema, position: positionSchema });
const transfer = versioned.extend({ boardId: idSchema, targetColumnId: idSchema.optional() });
const noAccess = () => privateJson({ error: "Not found" }, 404);
const stale = () => privateJson({ error: "Conflict. Check the version and workflow." }, 409);

export async function api(request: Request, path: string[]) {
  const header = request.headers.get("authorization");
  const match = /^Bearer (kan_[a-f0-9]{64})$/.exec(header ?? "");
  const token =
    match &&
    (await prisma.apiToken.findUnique({
      where: { calendarOnly: false, tokenHash: digest(match[1]), expiresAt: { gt: new Date() } },
      select: { writable: true, user: { select: userFields } },
    }));
  if (!token) return privateJson({ error: "Invalid or expired API token" }, 401);
  const { user } = token;
  const { method } = request;
  const [resource, id, operation] = path;
  if (path.length > 3 || (id && !idSchema.safeParse(id).success)) return noAccess();
  try {
    if (method === "GET") {
      if (operation) return noAccess();
      if (resource === "boards") {
        if (!id)
          return privateJson(
            await prisma.board.findMany({
              where: visibleBoards(user),
              select: { id: true, title: true, visibility: true },
              orderBy: { title: "asc" },
            })
          );
        const board = await prisma.board.findFirst({
          where: { id, ...visibleBoards(user) },
          include: { columns },
        });
        return board ? privateJson(board) : noAccess();
      }
      if (resource !== "tasks") return noAccess();
      if (id) {
        const task = await prisma.task.findFirst({
          where: { id, ...visibleTasks(user) },
          include: {
            ...taskInclude,
            comments: { orderBy: { createdAt: "asc" } },
            history: { orderBy: { createdAt: "desc" } },
          },
        });
        return task ? privateJson(task) : noAccess();
      }
      const params = Object.fromEntries(new URL(request.url).searchParams);
      const { page, board, q } = z
        .object({
          page: z.coerce.number().int().min(1).max(100000).default(1),
          board: idSchema.optional(),
          q: z.string().max(200).optional(),
        })
        .parse(params);
      const tasks = await prisma.task.findMany({
        where: {
          ...visibleTasks(user),
          archivedAt: null,
          ...(q && { title: { contains: q } }),
          ...(board && { column: { boardId: board } }),
        },
        include: taskInclude,
        orderBy: { id: "asc" },
        skip: 50 * (page - 1),
        take: 51,
      });
      return privateJson({ items: tasks.slice(0, 50), next: tasks.length > 50 ? page + 1 : null });
    }
    if (!token.writable || user.role === "VIEWER") return privateJson({ error: "Read only" }, 403);
    if (resource !== "tasks") return noAccess();
    const body: unknown = JSON.parse(await boundedBody(request));
    if (method === "POST" && !id) {
      const { columnId, ...input } = createSchema.parse(body);
      return privateJson(await addTask(user, columnId, input), 201);
    }
    if (!id) return noAccess();
    if (method === "PATCH" && !operation) {
      const { version, patch } = update.parse(body);
      const task = await editTask(user, id, version, patch);
      return task ? privateJson(task) : stale();
    }
    if (method === "DELETE" && !operation)
      return privateJson(await archive(user, id, versioned.parse(body).version, true));
    if (method !== "POST") return noAccess();
    switch (operation) {
      case "comments":
        return privateJson(
          await postComment(user, id, z.strictObject({ body: commentSchema }).parse(body).body),
          201
        );
      case "move": {
        const { version, ...target } = move.parse(body);
        return privateJson(await placeTask(user, id, version, target));
      }
      case "assign": {
        const { version, ...target } = transfer.parse(body);
        return privateJson(await placeTask(user, id, version, target));
      }
      case "archive":
        return privateJson(await archive(user, id, versioned.parse(body).version));
      case "restore":
        return privateJson(await restore(user, id, versioned.parse(body).version));
      default:
        return noAccess();
    }
  } catch (error) {
    if (error instanceof WorkflowError) return privateJson({ error: error.message }, 409);
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return privateJson({ error: "Invalid request body or query" }, 400);
    if (error instanceof Error && /changed|position|Move the task/.test(error.message))
      return stale();
    return noAccess();
  }
}
