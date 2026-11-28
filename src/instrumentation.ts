/**
 * Runs once per server start. Logs every unhandled request error as one structured line (route,
 * method, digest, message) with no user data, so errors are searchable in Vercel logs and can be
 * forwarded to an error tracker later. Next.js still shows the visitor the error page.
 */
export function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string },
) {
  const e = error as { message?: string; digest?: string } | undefined;
  console.error(
    JSON.stringify({
      level: "error",
      event: "request_error",
      route: context.routePath,
      type: context.routeType,
      method: request.method,
      path: request.path.split("?")[0],
      digest: e?.digest,
      message: String(e?.message ?? error).slice(0, 300),
    }),
  );
}
