"use client";

import { create } from "zustand";
import type {
  BacklogTask,
  BoardSummary,
  Priority,
  TaskStatus,
} from "@/lib/types";
import * as actions from "@/lib/actions";

interface BacklogState {
  tasks: BacklogTask[];
  boards: BoardSummary[];
  isLoading: boolean;

  fetchTasks: () => Promise<void>;
  fetchBoards: () => Promise<void>;

  createTask: (
    title: string,
    description: string,
    priority: Priority,
    status: TaskStatus,
    assigneeId: string | null
  ) => Promise<void>;

  updateTask: (
    taskId: string,
    data: {
      title?: string;
      description?: string | null;
      priority?: Priority;
      status?: TaskStatus;
      assigneeId?: string | null;
    },
    version: number
  ) => Promise<void>;

  deleteTask: (taskId: string, version: number) => Promise<void>;

  assignToBoard: (taskId: string, boardId: string, version: number) => Promise<void>;
  unassignFromBoard: (taskId: string, version: number) => Promise<void>;
}

export const useBacklogStore = create<BacklogState>((set) => ({
  tasks: [],
  boards: [],
  isLoading: false,

  fetchTasks: async () => {
    set({ isLoading: true });
    try {
      const tasks = await actions.getBacklogTasks();
      set({ tasks });
    } catch {
      set({ tasks: [] });
    } finally {
      set({ isLoading: false });
    }
  },

  fetchBoards: async () => {
    try {
      const boards = await actions.getBoardSummaries();
      set({ boards });
    } catch {
      set({ boards: [] });
    }
  },

  createTask: async (title, description, priority, status, assigneeId) => {
    const task = await actions.createBacklogTask(
      title,
      description,
      priority,
      status,
      assigneeId
    );
    set((state) => ({ tasks: [task, ...state.tasks] }));
  },

  updateTask: async (taskId, data, version) => {
    const task = await actions.updateBacklogTask(taskId, data, version);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? task : t)),
    }));
  },

  deleteTask: async (taskId, version) => {
    await actions.deleteTask(taskId, version);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== taskId),
    }));
  },

  assignToBoard: async (taskId, boardId, version) => {
    const task = await actions.assignTaskToBoard(taskId, boardId, version);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? task : t)),
    }));
  },

  unassignFromBoard: async (taskId, version) => {
    const task = await actions.unassignTaskFromBoard(taskId, version);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === taskId ? task : t)),
    }));
  },
}));
