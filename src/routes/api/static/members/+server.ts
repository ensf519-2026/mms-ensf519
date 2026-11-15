import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";

import { getDb } from "$lib/server/db";
import { toStaticMembers } from "$lib/server/static-directory";

export const prerender = true;

/**
 * Build-time export of the whole member directory. The static site keeps the
 * browse/search experience client-side, reading this single JSON document
 * instead of calling the (non-existent) server API.
 */
export const GET: RequestHandler = async () => {
    const members = await toStaticMembers(getDb(undefined));
    return json({ members });
};
