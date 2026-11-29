import { createHandlers } from "./lib/handlers.js";
import { run } from "./functions/_adapt.js";
export default {
  async fetch(request, env) {
    const p = new URL(request.url).pathname;
    if (p === "/api/air" || p === "/api/plan") {
      const h = createHandlers({ env });
      return run(p === "/api/air" ? h.air : h.plan, request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
