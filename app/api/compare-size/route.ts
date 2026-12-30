import { compareRoomSize } from "../../../lib/agent.ts";
import { getSite } from "../../../lib/load.ts";

export const GET = async (req: Request) => Response.json(compareRoomSize(await getSite(), new URL(req.url).searchParams));
