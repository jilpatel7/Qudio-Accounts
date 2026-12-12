import "server-only";
import { redirect, notFound } from "next/navigation";
import { AccessError } from "../access";
export async function portalPage<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof AccessError && error.status === 401)
      redirect("/portal/login");
    if (error instanceof AccessError && error.destination)
      redirect(error.destination);
    if (error instanceof AccessError && error.status === 404) notFound();
    throw error;
  }
}
