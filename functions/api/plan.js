import { sharedHandlers } from "../../lib/handlers.js";
import { run } from "../_adapt.js";
export const onRequest = ({ request, env }) => run(sharedHandlers(env).plan, request, env);
