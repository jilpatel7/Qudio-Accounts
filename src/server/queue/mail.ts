import "server-only";
import { randomUUID } from "node:crypto";
import { symmetricEncrypt } from "better-auth/crypto";
import { mailJob } from "../db/queue-schema";
import { getServerConfig } from "../config";
import type { OperationTransaction } from "../operations/transactions";
export type MailPayload = {
  to: string;
  subject: string;
  text: string;
  recipientId?: string;
  triggerDate?: string;
};
export async function enqueueMail(
  tx: OperationTransaction,
  input: {
    firmId: string;
    dedupeKey: string;
    kind: string;
    entityId?: string;
    entityVersion?: number;
    payload: MailPayload;
  },
) {
  const { payload, ...metadata } = input;
  await tx
    .insert(mailJob)
    .values({
      id: randomUUID(),
      ...metadata,
      payload: await symmetricEncrypt({
        key: getServerConfig().secret,
        data: JSON.stringify(payload),
      }),
    })
    .onConflictDoNothing({ target: mailJob.dedupeKey });
}
