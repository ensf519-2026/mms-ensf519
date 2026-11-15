import type { PageServerLoad } from "./$types";

// Static build: the create form is handled client-side (see hooks.client.ts).
export const load: PageServerLoad = async () => ({});
