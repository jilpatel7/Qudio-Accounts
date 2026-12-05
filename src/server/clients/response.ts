import { ClientInputError } from "@/lib/client-validation";
import { accessResponse, AccessError } from "../access";
export function clientError(error: unknown) {
  if (error instanceof ClientInputError)
    return accessResponse(
      new AccessError(400, "INVALID_CLIENT_INPUT", error.message),
    );
  const cause =
    error && typeof error === "object" && "cause" in error
      ? error.cause
      : error;
  if (
    cause &&
    typeof cause === "object" &&
    "code" in cause &&
    cause.code === "23505"
  )
    return accessResponse(
      new AccessError(
        409,
        "DUPLICATE_CONTACT",
        "This client already has a contact with that email address.",
      ),
    );
  return accessResponse(error);
}
