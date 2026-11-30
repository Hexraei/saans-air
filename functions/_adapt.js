// Adapts the Node-style handlers in lib/ to Cloudflare Pages Functions.
const MAX_BODY = 4096;
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export async function run(handler, request, env) {
  const url = new URL(request.url);
  const text = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
  if (text.length > MAX_BODY) return json(413, { error: "request too large" });
  const headers = Object.fromEntries(request.headers);
  headers["x-forwarded-for"] = request.headers.get("cf-connecting-ip") || "unknown";
  const req = { method: request.method, url: url.pathname + url.search, headers, body: text, socket: {} };
  return new Promise((resolve) => {
    const h = new Headers();
    const res = {
      statusCode: 200,
      setHeader: (k, v) => h.set(k, v),
      end: (b) => resolve(new Response(b, { status: res.statusCode, headers: h })),
    };
    // A handler that throws must still answer, otherwise the request would hang.
    Promise.resolve(handler(req, res)).catch(() => resolve(json(500, { error: "Something went wrong." })));
  });
}
