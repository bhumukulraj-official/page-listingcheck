import { getAppEnv } from "./env";
import { logger } from "./logger";

// IR-06: Next.js only logs register() errors and keeps serving, so exit explicitly on bad config.
export function validateEnvAtBoot(): void {
  try {
    getAppEnv();
  } catch (error) {
    logger.error("app.boot.env_invalid", {
      errorCode: "CONFIG_INCOMPLETE",
      meta: { reason: error instanceof Error ? error.message : "unknown" },
    });
    process.exit(1);
  }
}
