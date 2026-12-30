import "dotenv/config";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/features/auth/password";
import { passwordSchema } from "../src/features/auth/schemas";

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url?.startsWith("file:") || process.env.NODE_ENV === "production") {
    throw new Error("Seeding is restricted to local development databases.");
  }
  const password = passwordSchema.parse(process.env.SEED_ADMIN_PASSWORD);
  const passwordHash = await hashPassword(password);
  const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
  try {
    await prisma.$transaction(async (tx) => {
      if ((await tx.user.count()) || (await tx.board.count()) || (await tx.task.count())) {
        throw new Error("Seed requires an empty database. Existing data was preserved.");
      }
      await tx.user.create({
        data: {
          firstName: "Kanban",
          lastName: "Admin",
          username: "admin",
          passwordHash,
          role: "ADMIN",
        },
      });
      const board = await tx.board.create({
        data: {
          title: "Project Board",
          columns: {
            create: [
              {
                title: "Backlog",
                position: 0,
                tasks: {
                  create: [
                    {
                      title: "Research competitors",
                      description: "Analyze top 5 competitor products and document findings",
                      status: "OPEN",
                      priority: "LOW",
                      position: 0,
                    },
                    {
                      title: "Define MVP features",
                      description: "Create a prioritized list of must-have features for launch",
                      status: "OPEN",
                      priority: "HIGH",
                      position: 1,
                    },
                  ],
                },
              },
              {
                title: "To Do",
                position: 1,
                tasks: {
                  create: [
                    {
                      title: "Design database schema",
                      description: "Create ER diagram and define all table relationships",
                      status: "OPEN",
                      priority: "HIGH",
                      position: 0,
                    },
                    {
                      title: "Set up CI/CD pipeline",
                      description: "Configure GitHub Actions for automated testing and deployment",
                      status: "OPEN",
                      priority: "MEDIUM",
                      position: 1,
                    },
                    {
                      title: "Write API documentation",
                      description: "Document all REST endpoints with request/response examples",
                      status: "OPEN",
                      priority: "LOW",
                      position: 2,
                    },
                  ],
                },
              },
              {
                title: "In Progress",
                category: "IN_PROGRESS",
                position: 2,
                tasks: {
                  create: [
                    {
                      title: "Build authentication flow",
                      description: "Implement login, signup, and password reset with JWT tokens",
                      status: "OPEN",
                      priority: "HIGH",
                      position: 0,
                    },
                    {
                      title: "Create landing page",
                      description:
                        "Design and implement the marketing landing page with hero section",
                      status: "OPEN",
                      priority: "MEDIUM",
                      position: 1,
                    },
                  ],
                },
              },
              {
                title: "Done",
                category: "DONE",
                position: 3,
                tasks: {
                  create: [
                    {
                      title: "Project kickoff meeting",
                      description: "Align team on goals, timeline, and responsibilities",
                      status: "DONE",
                      completedAt: new Date(),
                      priority: "MEDIUM",
                      position: 0,
                    },
                  ],
                },
              },
            ],
          },
        },
      });
      const cards = await tx.task.findMany({ include: { column: true } });
      const now = new Date();
      for (const task of cards) {
        const c = task.column!;
        const startedAt = c.category === "IN_PROGRESS" ? now : null;
        if (startedAt) await tx.task.update({ where: { id: task.id }, data: { startedAt } });
        await tx.stageVisit.create({
          data: {
            taskId: task.id,
            boardId: board.id,
            columnId: c.id,
            title: c.title,
            category: c.category,
            enteredAt: now,
            startedAt,
          },
        });
      }
    });
    console.log("Created the sample board and local admin.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
