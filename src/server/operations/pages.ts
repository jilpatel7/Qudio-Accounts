import "server-only";
import { notFound, redirect } from "next/navigation";
import { AccessError } from "../access";
export async function operationPage<T>(operation: Promise<T>): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if (error instanceof AccessError && error.destination)
      redirect(error.destination);
    if (error instanceof AccessError && [403, 404].includes(error.status))
      notFound();
    throw error;
  }
}
