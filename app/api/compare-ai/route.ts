import { compareAiRent } from "../../../lib/agent.ts";
import { getSite } from "../../../lib/load.ts";

export const GET = async (req: Request) => Response.json(compareAiRent(await getSite(), new URL(req.url).searchParams));
