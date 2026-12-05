import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AccessError } from "../access";
import {
  listClients,
  clientDetails,
  clientActivity,
  type ClientSearch,
} from "./reads";
async function clientPage<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if (error instanceof AccessError && error.destination)
      redirect(error.destination);
    if (error instanceof AccessError && error.status === 404) notFound();
    throw error;
  }
}
export const clientPageContext = cache(
  async (firmId: string, clientId: string) =>
    clientPage(clientDetails(await headers(), firmId, clientId)),
);
export async function clientDirectory(firmId: string, search: ClientSearch) {
  return clientPage(listClients(await headers(), firmId, search));
}
export async function clientHistory(
  firmId: string,
  clientId: string,
  page?: string,
) {
  return clientPage(clientActivity(await headers(), firmId, clientId, page));
}
