import "server-only";
import { prisma } from "@/lib/db/client";
import type { SafeUser } from "@/lib/types";
import { writableTask } from "./access";
import { record } from "./history";

export function postComment(user: SafeUser, taskId: string, body: string) {
  return prisma.$transaction(async (tx) => {
    await writableTask(tx, user, taskId);
    const comment = await tx.taskComment.create({
      data: { taskId, body, authorId: user.id, authorName: user.username },
    });
    // The event records the comment ID only. Deleting a comment removes its text.
    await record(tx, user, taskId, [
      { eventType: "COMMENT_ADDED", newValue: { commentId: comment.id }, mentionText: body },
    ]);
    return comment;
  });
}

export function editComment(
  user: SafeUser,
  taskId: string,
  id: string,
  version: number,
  body: string
) {
  return prisma.$transaction(async (tx) => {
    await writableTask(tx, user, taskId);
    const existing = await tx.taskComment.findFirstOrThrow({
      where: { id, taskId, version, authorId: user.id },
    });
    if (existing.body === body) return existing;
    const edited = await tx.taskComment.update({
      where: { id, taskId, version, authorId: user.id },
      data: { body, version: { increment: 1 } },
    });
    await record(tx, user, taskId, [
      { eventType: "COMMENT_EDITED", newValue: { commentId: id }, mentionText: body },
    ]);
    return edited;
  });
}

export function removeComment(user: SafeUser, taskId: string, id: string, version: number) {
  return prisma.$transaction(async (tx) => {
    await writableTask(tx, user, taskId);
    await tx.taskComment.delete({
      where: { id, taskId, version, ...(user.role === "ADMIN" ? {} : { authorId: user.id }) },
    });
    await record(tx, user, taskId, [{ eventType: "COMMENT_DELETED", oldValue: { commentId: id } }]);
  });
}
