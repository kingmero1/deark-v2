import "server-only";
import { requireWorkspace, canEdit } from "./workspace";

/** Workspace context for a mutation; throws if the user is a viewer. */
export async function editorContext() {
  const ctx = await requireWorkspace();
  if (!canEdit(ctx.role)) throw new Error("You have view-only access to this workspace.");
  return ctx;
}
