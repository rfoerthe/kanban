"use client";

import { create } from "zustand";
import type {
  BoardWithColumns,
  ColumnWithTasks,
  Priority,
  ColumnCategory,
} from "@/lib/types";
import { previewTaskMove, previewColumnMove } from "./preview";
import * as taskActions from "@/features/tasks/actions";
import * as boardActions from "@/features/boards/actions";
import * as boardQueries from "@/features/boards/queries";

interface BoardState {
  boards: BoardWithColumns[];
  activeBoardId: string | null;
  isLoading: boolean;

  setBoards: (boards: BoardWithColumns[]) => void;
  setActiveBoardId: (id: string | null) => void;
  getActiveBoard: () => BoardWithColumns | undefined;
  fetchBoards: () => Promise<void>;

  createBoard: (title: string) => Promise<void>;
  updateBoard: (boardId: string, title: string) => Promise<void>;
  deleteBoard: (boardId: string) => Promise<void>;

  createColumn: (boardId: string, title: string, category: ColumnCategory) => Promise<void>;
  updateColumn: (columnId: string, title: string, category: ColumnCategory) => Promise<void>;
  deleteColumn: (columnId: string) => Promise<void>;

  createTask: (
    columnId: string,
    title: string,
    description: string,
    priority: Priority,
    assigneeId: string | null
  ) => Promise<void>;
  updateTask: (
    taskId: string,
    data: {
      title?: string;
      description?: string | null;
      priority?: Priority;
      assigneeId?: string | null;
    },
    version: number
  ) => Promise<void>;
  deleteTask: (taskId: string, version: number) => Promise<void>;

  persistTaskMove: (taskId: string, targetColumnId: string, position: number, version: number) => Promise<void>;
  persistColumnReorder: (
    columnId: string,
    newPosition: number
  ) => Promise<void>;
}

export const useBoardStore = create<BoardState>((set, get) => ({
  boards: [],
  activeBoardId: null,
  isLoading: false,

  setBoards: (boards) => set({ boards }),

  setActiveBoardId: (id) => set({ activeBoardId: id }),

  getActiveBoard: () => {
    const { boards, activeBoardId } = get();
    return boards.find((b) => b.id === activeBoardId);
  },

  fetchBoards: async () => {
    try {
      const boards = await boardQueries.getBoards();
      set({ boards });
      const { activeBoardId } = get();
      if (!activeBoardId && boards.length > 0) {
        set({ activeBoardId: boards[0].id });
      }
    } catch {
      set({ boards: [] });
    }
  },

  createBoard: async (title) => {
    const board = await boardActions.createBoard(title);
    set((state) => ({
      boards: [board, ...state.boards],
      activeBoardId: board.id,
    }));
  },

  updateBoard: async (boardId, title) => {
    await boardActions.updateBoard(boardId, title);
    set((state) => ({
      boards: state.boards.map((b) =>
        b.id === boardId ? { ...b, title } : b
      ),
    }));
  },

  deleteBoard: async (boardId) => {
    await boardActions.deleteBoard(boardId);
    set((state) => {
      const filtered = state.boards.filter((b) => b.id !== boardId);
      return {
        boards: filtered,
        activeBoardId:
          state.activeBoardId === boardId
            ? filtered[0]?.id ?? null
            : state.activeBoardId,
      };
    });
  },

  createColumn: async (boardId, title, category) => {
    const column = await boardActions.createColumn(boardId, title, category);
    const columnWithTasks: ColumnWithTasks = { ...column, tasks: column.tasks };
    set((state) => ({
      boards: state.boards.map((b) =>
        b.id === boardId
          ? { ...b, columns: [...b.columns, columnWithTasks] }
          : b
      ),
    }));
  },

  updateColumn: async (columnId, title, category) => {
    const updated = await boardActions.updateColumn(columnId, title, category);
    set((state) => ({
      boards: state.boards.map((b) => ({
        ...b,
        columns: b.columns.map((c) =>
          c.id === columnId ? updated : c
        ),
      })),
    }));
  },

  deleteColumn: async (columnId) => {
    await boardActions.deleteColumn(columnId);
    set((state) => ({
      boards: state.boards.map((b) => ({
        ...b,
        columns: b.columns.filter((c) => c.id !== columnId).map((c, position) => ({ ...c, position })),
      })),
    }));
  },

  createTask: async (columnId, title, description, priority, assigneeId) => {
    const task = await taskActions.createTask(columnId, title, description, priority, assigneeId);
    set((state) => ({
      boards: state.boards.map((b) => ({
        ...b,
        columns: b.columns.map((c) =>
          c.id === columnId ? { ...c, tasks: [...c.tasks, task] } : c
        ),
      })),
    }));
  },

  updateTask: async (taskId, data, version) => {
    const task = await taskActions.updateTask(taskId, data, version);
    set((state) => ({
      boards: state.boards.map((b) => ({
        ...b,
        columns: b.columns.map((c) => ({
          ...c,
          tasks: c.tasks.map((t) =>
            t.id === taskId ? { ...t, ...task } : t
          ),
        })),
      })),
    }));
  },

  deleteTask: async (taskId, version) => {
    await taskActions.deleteTask(taskId, version);
    set((state) => ({
      boards: state.boards.map((b) => ({
        ...b,
        columns: b.columns.map((c) => ({
          ...c,
          tasks: c.tasks.filter((t) => t.id !== taskId).map((t, position) => ({ ...t, position })),
        })),
      })),
    }));
  },

  persistTaskMove: async (id, columnId, position, version) => {
    set(({ boards }) => ({ boards: boards.map((board) => previewTaskMove(board, id, columnId, position)) }));
    try {
      const updated = await taskActions.moveTask(id, columnId, position, version);
      set(({ boards }) => ({ boards: boards.map((board) => ({
        ...board,
        columns: board.columns.map((column) => ({
          ...column, tasks: column.tasks.map((task) => task.id === id ? updated : task),
        })),
      })) }));
    } catch {
      await get().fetchBoards();
    }
  },

  persistColumnReorder: async (columnId, newPosition) => {
    set(({ boards }) => ({ boards: boards.map((b) => previewColumnMove(b, columnId, newPosition)) }));
    try {
      await boardActions.reorderColumns(columnId, newPosition);
    } catch (error) {
      console.error("Failed to persist column reorder:", error);
      const boards = await boardQueries.getBoards();
      set({ boards });
    }
  },
}));
