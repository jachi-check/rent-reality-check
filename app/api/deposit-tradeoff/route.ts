import { depositTradeoff } from "../../../lib/agent.ts";

export const GET = (req: Request) => Response.json(depositTradeoff(new URL(req.url).searchParams));
