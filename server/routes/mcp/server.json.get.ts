import manifest from "../../../public/mcp/server.json";

/**
 * Serve MCP server.json with CORS so install.apicommons.org can fetch it.
 * Importing the JSON bundles it into the Nitro server (works in Docker/.output).
 */
export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Max-Age": "86400",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "public, max-age=300, s-maxage=300",
  });

  if (getMethod(event) === "OPTIONS") {
    setResponseStatus(event, 204);
    return null;
  }

  return manifest;
});
