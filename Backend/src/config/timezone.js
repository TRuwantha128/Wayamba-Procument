// The university works in Sri Lanka time. Hosting servers usually run in UTC,
// which made dates built on the server (e.g. the YYMMDD in a PR number) show
// the previous day for anything done between 00:00 and 05:30 local time.
// Set TZ in the host's environment to override.
process.env.TZ = process.env.TZ || "Asia/Colombo";
