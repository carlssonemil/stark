import { useEffect } from "react";
import { reportError } from "./browser";

/** For error pages. Errors with a digest come from the server, which has already reported them. */
export function useReportError(error: Error & { digest?: string }) {
  useEffect(() => {
    if (!error.digest) reportError(error);
  }, [error]);
}
