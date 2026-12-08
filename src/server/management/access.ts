import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { member, session } from "../db/schema";
import { firm, auditEvent } from "../db/firm-schema";
import { clientManager } from "../clients/writes";
import type { FirmContext } from "../clients/access";
import { AccessError } from "../access";
import {
  consumeOperationRateLimit,
  type OperationTransaction,
} from "../operations/transactions";
export const requireManager = clientManager;
export async function lockFirmManager(
  tx: OperationTransaction,
  context: FirmContext,
) {
  // Serialize firm administration so two owners cannot race role changes/invitation acceptance.
  const [profile] = await tx
    .select({ id: firm.id })
    .from(firm)
    .where(eq(firm.id, context.workspace.id))
    .for("update");
  if (!profile)
    throw new AccessError(404, "FIRM_NOT_FOUND", "This firm is unavailable.");
  const [permission] = await tx
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.organizationId, profile.id),
        eq(member.userId, context.account.user.id),
      ),
    )
    .for("share");
  if (!permission || !["owner", "admin"].includes(permission.role))
    throw new AccessError(
      403,
      "MANAGER_REQUIRED",
      "Your management permission is unavailable.",
    );
  const [active] = await tx
    .select({ id: session.id })
    .from(session)
    .where(
      and(
        eq(session.id, context.account.session.id),
        eq(session.userId, context.account.user.id),
        gt(session.expiresAt, new Date()),
      ),
    )
    .for("share");
  if (!active)
    throw new AccessError(
      401,
      "SIGN_IN_REQUIRED",
      "Sign in again to continue.",
      "/login",
    );
  await consumeOperationRateLimit(
    tx,
    context.account.user.id,
    "management",
    60,
  );
  return {
    ...context,
    workspace: { ...context.workspace, role: permission.role },
  };
}
export function managementLog(
  tx: OperationTransaction,
  context: FirmContext,
  action: string,
) {
  return tx.insert(auditEvent).values({
    id: randomUUID(),
    firmId: context.workspace.id,
    actorId: context.account.user.id,
    action,
  });
}
