// Browser-side stand-in for the API routes that no longer exist on a static
// host. Only the endpoints the UI actually calls are answered here.
import {
    directoryQueryFromUrl,
    loadStaticMembers,
    queryDirectory,
    searchMemberOptions,
} from "./static-directory";

const DIRECTORY_PATH = "/api/members/directory";
const SEARCH_PATH = "/api/members/search";

function jsonResponse(body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
    });
}

function toRequest(input: RequestInfo | URL, init?: RequestInit): Request {
    if (input instanceof Request) return input;
    return new Request(input instanceof URL ? input.href : input, init);
}

export function installStaticApi(): void {
    if (typeof window === "undefined" || typeof window.fetch !== "function") return;

    const originalFetch = window.fetch.bind(window);

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        let url: URL;
        try {
            url = new URL(toRequest(input, init).url, window.location.origin);
        } catch {
            return originalFetch(input as RequestInfo, init);
        }

        if (url.origin !== window.location.origin) {
            return originalFetch(input as RequestInfo, init);
        }

        if (url.pathname === DIRECTORY_PATH) {
            const members = await loadStaticMembers();
            return jsonResponse({ data: queryDirectory(members, directoryQueryFromUrl(url)) });
        }

        if (url.pathname === SEARCH_PATH) {
            const members = await loadStaticMembers();
            const limit = Number(url.searchParams.get("limit") ?? "10") || 10;
            return jsonResponse(
                searchMemberOptions(members, url.searchParams.get("q") ?? "", limit),
            );
        }

        return originalFetch(input as RequestInfo, init);
    };
}
