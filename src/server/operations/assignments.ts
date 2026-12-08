import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { member } from "../db/schema";
import { clientAssignment } from "../db/client-schema";
import { AccessError } from "../errors";
import type { OperationTransaction } from "./transactions";
export async function validateWorkPeople(
  tx: OperationTransaction,
  context: { workspace: { id: string } },
  clientId: string,
  assigneeId: string | null,
  reviewerId: string | null,
) {
  const ids = [
    ...new Set([assigneeId, reviewerId].filter((id): id is string => !!id)),
  ];
  if (!ids.length) return;
  const people = await tx
    .select({ userId: member.userId, role: member.role })
    .from(member)
    .where(
      and(
        eq(member.organizationId, context.workspace.id),
        inArray(member.userId, ids),
      ),
    )
    .for("share");
  if (people.length !== ids.length)
    throw new AccessError(
      400,
      "INVALID_ASSIGNMENT",
      "Choose current staff of this firm.",
    );
  const employees = people.filter((person) => person.role === "member");
  if (
    people.some((person) => !["owner", "admin", "member"].includes(person.role))
  )
    throw new AccessError(
      400,
      "INVALID_ASSIGNMENT",
      "This staff role cannot receive work.",
    );
  if (employees.length) {
    const assignments = await tx
      .select({ userId: clientAssignment.userId })
      .from(clientAssignment)
      .where(
        and(
          eq(clientAssignment.firmId, context.workspace.id),
          eq(clientAssignment.clientId, clientId),
          inArray(
            clientAssignment.userId,
            employees.map((person) => person.userId),
          ),
        ),
      )
      .for("share");
    if (assignments.length !== employees.length)
      throw new AccessError(
        400,
        "CLIENT_ASSIGNMENT_REQUIRED",
        "Assign these employees to the client in Contacts & Access first.",
      );
  }
}
