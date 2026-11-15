import type { PageServerLoad } from "./$types";

import { loadClientDetailPage } from "$lib/server/client-detail-page";
import { getDb } from "$lib/server/db";
import { listClientCodes } from "$lib/server/static-directory";
import { consumePageFlash } from "$lib/server/page-flash";

export const entries = async () => {
    const codes = await listClientCodes(getDb(undefined));
    return codes.map((id) => ({ id }));
};

export const load: PageServerLoad = async ({ cookies, params, platform }) => {
    const detail = await loadClientDetailPage(params, platform);
    const flash = consumePageFlash(cookies, `/members/${params.id}`);
    return { ...detail, flash };
};
