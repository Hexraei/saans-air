import { createHandlers } from "../../lib/handlers.js";
import { run } from "../_adapt.js";
export const onRequest = ({ request, env }) => run(createHandlers({ env }).plan, request, env);
