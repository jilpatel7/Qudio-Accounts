import "server-only";
import { and, eq, sql, type AnyColumn } from "drizzle-orm";
import { getDatabase } from "../db";
import { member } from "../db/schema";
import { workItem } from "../db/operations-schema";
import { accessInvitation } from "../db/access-schema";
import { AccessError } from "../access";
import { objectInput } from "@/lib/client-validation";
import { requireManager, lockFirmManager, managementLog } from "./access";
export async function changeMember(
  headers: Headers,
  firmId: string,
  id: string,
  input: unknown,
) {
  const context = await requireManager(headers, firmId),
    data = objectInput(input);
  if (data.action !== "remove" && data.action !== "role")
    throw new AccessError(
      400,
      "INVALID_ACTION",
      "Choose a role change or removal.",
    );
  return getDatabase().transaction(async (tx) => {
    const current = await lockFirmManager(tx, context),
      [target] = await tx
        .select()
        .from(member)
        .where(and(eq(member.id, id), eq(member.organizationId, firmId)))
        .for("update");
    if (!target)
      throw new AccessError(
        404,
        "MEMBER_NOT_FOUND",
        "This membership is unavailable.",
      );
    if (data.expectedRole !== target.role)
      throw new AccessError(
        409,
        "STALE_MEMBERSHIP",
        "This membership changed. Reload first.",
      );
    if (target.role === "owner" || target.userId === current.account.user.id)
      throw new AccessError(
        403,
        "PROTECTED_MEMBERSHIP",
        "Owners and your own membership cannot be changed here.",
      );
    if (
      current.workspace.role !== "owner" &&
      (target.role !== "member" || data.role === "admin")
    )
      throw new AccessError(
        403,
        "OWNER_REQUIRED",
        "Only an owner can manage administrators.",
      );
    if (data.action === "role") {
      if (data.role !== "admin" && data.role !== "member")
        throw new AccessError(400, "INVALID_ROLE", "Choose admin or employee.");
      await tx.update(member).set({ role: data.role }).where(eq(member.id, id));
    } else {
      await tx.delete(member).where(eq(member.id, id));
      // Removing staff clears operational ownership so reports do not imply they can still act.
      await tx
        .update(workItem)
        .set({
          assigneeId: null,
          version: sqlIncrement(workItem.version),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workItem.firmId, firmId),
            eq(workItem.assigneeId, target.userId),
          ),
        );
      await tx
        .update(workItem)
        .set({
          reviewerId: null,
          version: sqlIncrement(workItem.version),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(workItem.firmId, firmId),
            eq(workItem.reviewerId, target.userId),
          ),
        );
      await tx
        .update(accessInvitation)
        .set({ state: "revoked", updatedAt: new Date() })
        .where(
          and(
            eq(accessInvitation.firmId, firmId),
            eq(accessInvitation.inviterId, target.userId),
            eq(accessInvitation.state, "pending"),
          ),
        );
    }
    await managementLog(
      tx,
      current,
      `staff.${data.action === "remove" ? "removed" : "role_changed"}`,
    );
    return { id };
  });
}
const sqlIncrement = (column: AnyColumn) => sql`${column}+1`;
