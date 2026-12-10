// Runs once when the Next.js server starts.
//
// This is where the work the old Backend/server.js did at start-up happens:
// create the database if needed, run the schema bootstrap and all migrations,
// start the push service and the hourly budget auto-reset.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  try {
    const { bootstrap } = await import("./src/server/bootstrap.js");
    await bootstrap();
  } catch (error) {
    // The web pages should still load so an administrator can see the error.
    // The first API call will report the same problem as a 503.
    console.error("Start-up could not prepare the database:", error?.message || error);
  }
}
