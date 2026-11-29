// Adapts the Node-style handlers in lib/ to Cloudflare Pages Functions.
export async function run(handler, request, env) {
  const text = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
  if (text.length > 4096) return new Response(JSON.stringify({ error: "request too large" }), { status: 413, headers: { "content-type": "application/json" } });
  const headers = Object.fromEntries(request.headers);
  headers["x-forwarded-for"] = request.headers.get("cf-connecting-ip") || "unknown";
  const req = { method: request.method, url: new URL(request.url).pathname + new URL(request.url).search, headers, body: text, socket: {} };
  return new Promise((resolve) => {
    const h = new Headers();
    const res = {
      statusCode: 200,
      setHeader: (k, v) => h.set(k, v),
      end: (b) => resolve(new Response(b, { status: res.statusCode, headers: h })),
    };
    handler(req, res);
  });
}
