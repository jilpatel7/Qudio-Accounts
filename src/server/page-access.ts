import "server-only";
import { cache } from "react";
import { requireFirm } from "./firms";
import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { AccessError, requireAccount, requireWorkspaceSession } from "./access";

export async function pageAccount({ mfa = false }: { mfa?: boolean } = {}) {
  try {
    return mfa
      ? await requireWorkspaceSession(await headers())
      : await requireAccount(await headers());
  } catch (error) {
    if (error instanceof AccessError && error.destination)
      redirect(error.destination);
    throw error;
  }
}

// React cache lasts only for this server request; every page checks live membership again.
export const firmPageContext = cache(async (firmId: string) => {
  try {
    return await requireFirm(await headers(), firmId);
  } catch (error) {
    if (error instanceof AccessError && error.destination)
      redirect(error.destination);
    if (error instanceof AccessError && error.status === 404) {
      notFound();
    }
    throw error;
  }
});
