import "server-only";
import { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;
type Group = { columnId: string } | { boardId: string };

// SQLite checks uniqueness after every row. Park the moving item just above
// the list, then shift the affected range via a disjoint set of positions.
// Raw position-only updates deliberately leave siblings' edit versions intact.
async function shift(
  tx: Tx,
  group: Group,
  size: number,
  start: number,
  end: number,
  delta: -1 | 1
) {
  if (start > end) return;
  const target =
    "columnId" in group
      ? Prisma.sql`"Task" SET "position" = "position"`
      : Prisma.sql`"Column" SET "position" = "position"`;
  const filter =
    "columnId" in group
      ? Prisma.sql`"columnId" = ${group.columnId}`
      : Prisma.sql`"boardId" = ${group.boardId}`;
  const offset = size + 1;
  await tx.$executeRaw`UPDATE ${target} + ${offset} WHERE ${filter} AND "position" BETWEEN ${start} AND ${end}`;
  await tx.$executeRaw`UPDATE ${target} - ${offset} + ${delta} WHERE ${filter} AND "position" BETWEEN ${start + offset} AND ${end + offset}`;
}

export async function closeTaskGap(tx: Tx, columnId: string, position: number) {
  // Called after the item has left, so the former last index equals count.
  const count = await tx.task.count({ where: { columnId, archivedAt: null } });
  await shift(tx, { columnId }, count, position + 1, count, -1);
}

export async function closeColumnGap(tx: Tx, boardId: string, position: number) {
  const count = await tx.column.count({ where: { boardId } });
  await shift(tx, { boardId }, count, position + 1, count, -1);
}

export async function insertTaskAt(tx: Tx, columnId: string, position: number) {
  const count = await tx.task.count({ where: { columnId, archivedAt: null } });
  if (position > count) throw new Error("Invalid task position");
  await shift(tx, { columnId }, count, position, count - 1, 1);
}

export async function reorderColumn(tx: Tx, id: string, target: number) {
  const { boardId, position } = await tx.column.findUniqueOrThrow({ where: { id } });
  if (target === position) return;
  const count = await tx.column.count({ where: { boardId } });
  if (target >= count) throw new Error("Invalid column position");
  await tx.column.update({ where: { id }, data: { position: count } });
  if (target > position) await shift(tx, { boardId }, count, position + 1, target, -1);
  else await shift(tx, { boardId }, count, target, position - 1, 1);
  await tx.column.update({ where: { id }, data: { position: target } });
}
