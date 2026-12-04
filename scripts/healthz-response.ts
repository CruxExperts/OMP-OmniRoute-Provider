/** Exact response inferred from the pinned handler and observed lifecycle cases. */
export function healthzResponse(method: "GET" | "HEAD", sourceFile = "src/app/healthz/route.ts") {
  const get = method === "GET";
  const ready = get ? { type: "string", const: "ok\n" } : null;
  const unavailable = get ? { type: "string", enum: ["starting\n", "stopping\n"] } : null;
  const variant = (statusCode: "200" | "503", schema: typeof ready | typeof unavailable, length: string) => ({
    statusCode, ...(get ? {} : { body: "empty" as const }), sourceFiles: [sourceFile],
    content: [{ mediaType: "text/plain", schema, sourceFile }],
    headers: {
      "cache-control": { required: true, schema: { type: "string" as const, enum: ["no-store"] } },
      "content-length": { required: true, schema: { type: "string" as const, enum: [length] } },
      "content-type": { required: true, schema: { type: "string" as const, enum: ["text/plain; charset=utf-8"] } },
    },
  });
  return { mediaType: "text/plain", schema: get ? { type: "string", enum: ["ok\n", "starting\n", "stopping\n"] } : null,
    statusCodes: ["200", "503"], variants: [variant("200", ready, "3"), variant("503", unavailable, "9")] };
}
