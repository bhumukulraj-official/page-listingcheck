// IR-06: validate env at server boot so a missing variable stops `next start` instead of
// surfacing as a 500 on the first authenticated request.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateEnvAtBoot } = await import("@/lib/foundations/boot");
    validateEnvAtBoot();
  }
}
