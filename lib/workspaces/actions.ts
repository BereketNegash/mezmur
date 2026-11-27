"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";

import { getMyWorkspaces, WORKSPACE_COOKIE } from "./queries";

const schema = z.object({ workspaceId: z.uuid() });

/** Switches the active workspace after checking the user really belongs to it. */
export async function switchWorkspaceAction(
  workspaceId: string,
): Promise<{ ok: true; name: string } | { ok: false }> {
  const parsed = schema.safeParse({ workspaceId });
  const user = await getCurrentUser();
  if (!parsed.success || !user) return { ok: false };

  const workspace = (await getMyWorkspaces(user.id)).find((w) => w.id === parsed.data.workspaceId);
  if (!workspace) return { ok: false };

  (await cookies()).set(WORKSPACE_COOKIE, workspace.id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
  return { ok: true, name: workspace.name };
}
