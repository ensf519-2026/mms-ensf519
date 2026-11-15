import type { PageServerLoad } from "./$types";

import { loadClientDetailPage } from "$lib/server/client-detail-page";
import { getDb } from "$lib/server/db";
import { listClientCodes } from "$lib/server/static-directory";

export const load: PageServerLoad = async ({ params, platform }) =>
    loadClientDetailPage(params, platform);

// Static build: the update form is handled client-side (see hooks.client.ts).
export const entries = async () => {
    const codes = await listClientCodes(getDb(undefined));
    return codes.map((id) => ({ id }));
};
