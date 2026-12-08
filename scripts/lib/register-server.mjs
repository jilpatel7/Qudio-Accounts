import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
const root = process.cwd();
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only")
      return { url: "data:text/javascript,export {};", shortCircuit: true };
    if (specifier.startsWith("@/"))
      specifier = pathToFileURL(
        path.join(root, "src", specifier.slice(2)),
      ).href;
    try {
      return next(specifier, context);
    } catch (error) {
      if (
        error.code !== "ERR_MODULE_NOT_FOUND" &&
        error.code !== "ERR_UNSUPPORTED_DIR_IMPORT"
      )
        throw error;
      if (specifier.startsWith(".") || specifier.startsWith("file:"))
        for (const ending of [".ts", "/index.ts"]) {
          try {
            return next(specifier + ending, context);
          } catch {}
        }
      throw error;
    }
  },
});
