// Every API address of the system (/api/...) is served here.
//
// The request is handed to src/server, which still contains the original
// routes, middleware, controllers, services and repositories unchanged.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
// Report and backup downloads can take a while on a big year of data.
export const maxDuration = 300;

const handler = async (request) => {
  const { handleApiRequest } = await import("@/server/http/bridge.js");
  return handleApiRequest(request);
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
export const HEAD = handler;
export const OPTIONS = handler;
