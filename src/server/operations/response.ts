import { ClientInputError } from "@/lib/client-validation";
import { AccessError, accessResponse } from "../access";
export function operationError(error: unknown) {
  if (error instanceof ClientInputError)
    return accessResponse(
      new AccessError(400, "INVALID_OPERATION_INPUT", error.message),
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
        "RECORD_CONFLICT",
        "This record already exists or changed. Reload and try again.",
      ),
    );
  return accessResponse(error);
}
