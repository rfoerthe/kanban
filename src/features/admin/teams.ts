"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/client";
import { idSchema, titleSchema } from "@/lib/validation";
import { requireRole } from "@/features/auth/session";
import { audit } from "@/features/boards/management";
import { clearInvalidPeople } from "@/features/boards/members";

const teamSchema = z.strictObject({
  title: titleSchema,
  users: z.array(idSchema).max(1000),
  grants: z
    .array(z.strictObject({ boardId: idSchema, role: z.enum(["VIEWER", "EDITOR"]) }))
    .max(500),
});
export type TeamInput = z.infer<typeof teamSchema>;

export async function saveTeam(id: string | null, input: TeamInput | null) {
  const actor = await requireRole(["ADMIN"]);
  const teamId = idSchema.nullable().parse(id);
  const data = teamSchema.nullable().parse(input);
  if (!teamId && !data) throw new Error("Missing team");
  const saved = await prisma.$transaction(
    async (tx) => {
      const previous = teamId
        ? await tx.team.findUniqueOrThrow({ where: { id: teamId }, include: { boards: true } })
        : null;
      const affected = new Set(previous?.boards.map((b) => b.boardId));
      let key = teamId!;
      if (data) {
        const team = teamId
          ? await tx.team.update({ where: { id: teamId }, data: { title: data.title } })
          : await tx.team.create({ data: { title: data.title } });
        key = team.id;
        await tx.teamMember.deleteMany({ where: { teamId: key } });
        await tx.boardTeam.deleteMany({ where: { teamId: key } });
        if (data.users.length)
          await tx.teamMember.createMany({
            data: data.users.map((userId) => ({ userId, teamId: key })),
          });
        if (data.grants.length)
          await tx.boardTeam.createMany({ data: data.grants.map((g) => ({ ...g, teamId: key })) });
        for (const g of data.grants) affected.add(g.boardId);
      } else await tx.team.delete({ where: { id: key } });
      for (const boardId of affected) {
        const board = await tx.board.update({
          where: { id: boardId },
          data: { accessVersion: { increment: 1 } },
        });
        if (board.visibility === "RESTRICTED") await clearInvalidPeople(tx, actor, boardId);
      }
      await audit(actor, data ? "TEAM_SAVED" : "TEAM_DELETED", key, tx);
      return key;
    },
    { timeout: 30000 }
  );
  revalidatePath("/(workspace)", "layout");
  return saved;
}
