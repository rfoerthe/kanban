import type { BoardWithColumns } from "@/lib/types";

export function previewTaskMove(board: BoardWithColumns, taskId: string, columnId: string, index: number) {
  const source = board.columns.find((c) => c.tasks.some((task) => task.id === taskId));
  const task = source?.tasks.find((task) => task.id === taskId);
  const target = board.columns.find((c) => c.id === columnId);
  if (!source || !target || !task || index < 0 || index > target.tasks.length) return board;
  const columns = board.columns.map((column) => {
    if (column !== source && column !== target) return column;
    const tasks = column.tasks.filter((item) => item.id !== taskId);
    if (column === target) tasks.splice(index, 0, { ...task, columnId });
    return { ...column, tasks: tasks.map((item, position) => ({ ...item, position })) };
  });
  return { ...board, columns };
}

export function previewColumnMove(board: BoardWithColumns, columnId: string, index: number) {
  const previous = board.columns.findIndex((column) => column.id === columnId);
  if (previous < 0 || index < 0 || index >= board.columns.length || previous === index) return board;
  const columns = [...board.columns];
  const [moved] = columns.splice(previous, 1);
  columns.splice(index, 0, moved);
  return { ...board, columns: columns.map((col, position) => ({ ...col, position })) };
}
