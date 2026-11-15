// Client-side directory engine for the static build.
//
// The deployed site has no server: this module reproduces the directory
// behaviour (search, membership-status filter, sorting, pagination) over the
// JSON snapshot emitted at build time, and answers the same payload shapes the
// server API used to return.
import {
    DEFAULT_MEMBERSHIP_STATUS_FILTER,
    type MembershipStatusFilter,
} from "./membership-status-filter";
import type { ClientDirectorySort, ClientDirectorySortDirection } from "./client-directory";
import type { DropdownSearchItem } from "./dropdown-search";

export type StaticMember = {
    id: number;
    clientCode: string;
    clientType: string;
    membershipType: string;
    displayName: string;
    chineseName: string;
    englishName: string;
    lastPayment: string | null;
    lastMembershipYear: number | null;
    status: string;
};

export type DirectoryData = {
    members: StaticMember[];
    total: number;
    page: number;
    limit: number;
    search: string;
    clientType: string;
    lockClientType: boolean;
    membershipStatus: MembershipStatusFilter;
    sort: ClientDirectorySort;
    showMembershipStatusFilter: boolean;
};

export type DirectoryQuery = {
    search: string;
    page: number;
    limit: number;
    sort: ClientDirectorySort;
    membershipStatus: MembershipStatusFilter;
};

type StaticSearchResult = {
    options: DropdownSearchItem[];
    exactMatch: DropdownSearchItem | null;
    exactMatchCount: number;
};

const DEFAULT_SORT: ClientDirectorySort = { sort: null, dir: "desc" };

let membersPromise: Promise<StaticMember[]> | null = null;

/** Loads the build-time snapshot once per page load. */
export function loadStaticMembers(): Promise<StaticMember[]> {
    membersPromise ??= fetch("/api/static/members")
        .then((response) => {
            if (!response.ok) throw new Error(`Static directory request failed (${response.status})`);
            return response.json() as Promise<{ members: StaticMember[] }>;
        })
        .then((payload) => payload.members ?? []);
    return membersPromise;
}

function membershipBucket(member: StaticMember, currentYear: number): keyof MembershipStatusFilter {
    if (member.status.toLowerCase() === "disabled") return "includeDisabled";
    if (member.membershipType.toLowerCase() === "lifetime") return "includeLifetime";
    const year = member.lastMembershipYear;
    if (year !== null && year >= currentYear) return "includeActive";
    if (year !== null && year === currentYear - 1) return "includeWarning";
    return "includeExpired";
}

function membershipRank(member: StaticMember, currentYear: number): number {
    switch (membershipBucket(member, currentYear)) {
        case "includeDisabled":
            return 0;
        case "includeActive":
            return 1;
        case "includeLifetime":
            return 2;
        case "includeWarning":
            return 3;
        default:
            return 4;
    }
}

function searchableText(member: StaticMember): string {
    return [member.clientCode, member.displayName, member.chineseName, member.englishName]
        .join(" ")
        .toLowerCase();
}

function compareText(a: string, b: string): number {
    return a.localeCompare(b, undefined, { sensitivity: "base" });
}

function sortMembers(
    members: StaticMember[],
    sort: ClientDirectorySort,
    currentYear: number,
): StaticMember[] {
    const direction = sort.dir === "asc" ? 1 : -1;
    const sorted = [...members];
    sorted.sort((left, right) => {
        let result = 0;
        switch (sort.sort) {
            case "client_code":
                result = compareText(left.clientCode, right.clientCode);
                break;
            case "chinese_name":
                result = compareText(left.displayName, right.displayName);
                break;
            case "last_payment":
                result = (left.lastPayment ?? "").localeCompare(right.lastPayment ?? "");
                break;
            case "membership_status":
                result = membershipRank(left, currentYear) - membershipRank(right, currentYear);
                break;
            default:
                return right.id - left.id;
        }
        return result === 0 ? right.id - left.id : result * direction;
    });
    return sorted;
}

export function queryDirectory(
    members: StaticMember[],
    query: DirectoryQuery,
    options: { lockClientType?: boolean } = {},
): DirectoryData {
    const currentYear = new Date().getFullYear();
    const search = query.search.trim();
    const term = search.toLowerCase();
    const sort = query.sort ?? DEFAULT_SORT;
    const page = Math.max(query.page, 1);
    const limit = Math.max(query.limit, 1);

    const filtered = members.filter((member) => {
        if (!query.membershipStatus[membershipBucket(member, currentYear)]) return false;
        return term === "" || searchableText(member).includes(term);
    });

    const ordered = sortMembers(filtered, sort, currentYear);
    const start = (page - 1) * limit;

    return {
        members: ordered.slice(start, start + limit),
        total: ordered.length,
        page,
        limit,
        search,
        clientType: "Member",
        lockClientType: options.lockClientType ?? true,
        membershipStatus: query.membershipStatus,
        sort,
        showMembershipStatusFilter: true,
    };
}

function toSearchItem(member: StaticMember): DropdownSearchItem {
    const title = `${member.chineseName || member.displayName} (${member.clientCode})`;
    return {
        id: member.id,
        clientCode: member.clientCode,
        chineseName: member.chineseName,
        englishName: member.englishName || null,
        legalName: null,
        title,
        label: title,
        param_dict: {},
    } as unknown as DropdownSearchItem;
}

export function searchMemberOptions(
    members: StaticMember[],
    search: string,
    limit: number,
): StaticSearchResult {
    const term = search.trim().toLowerCase();
    if (!term) return { options: [], exactMatch: null, exactMatchCount: 0 };

    const matches = members
        .filter((member) => searchableText(member).includes(term))
        .sort((left, right) => {
            const exactLeft = left.clientCode.toLowerCase() === term ? 0 : 1;
            const exactRight = right.clientCode.toLowerCase() === term ? 0 : 1;
            return exactLeft - exactRight || compareText(left.chineseName, right.chineseName);
        });

    const resolvedLimit = Math.min(Math.max(Math.trunc(limit) || 10, 1), 50);
    const options = matches.slice(0, resolvedLimit).map(toSearchItem);
    const exactMatch =
        matches.find((member) => member.clientCode.toLowerCase() === term) ?? null;

    return {
        options,
        exactMatch: exactMatch ? toSearchItem(exactMatch) : null,
        exactMatchCount: exactMatch ? 1 : 0,
    };
}

export function directoryQueryFromUrl(url: URL): DirectoryQuery {
    return {
        search: url.searchParams.get("q") ?? "",
        page: Number(url.searchParams.get("page") ?? "1") || 1,
        limit: Number(url.searchParams.get("limit") ?? "20") || 20,
        sort: {
            sort: (url.searchParams.get("sort") as ClientDirectorySort["sort"]) ?? null,
            dir: (url.searchParams.get("dir") === "asc" ? "asc" : "desc") as ClientDirectorySortDirection,
        },
        membershipStatus: parseMembershipStatus(url.searchParams.get("mstat")),
    };
}

function parseMembershipStatus(value: string | null): MembershipStatusFilter {
    if (value == null || value.trim() === "") return { ...DEFAULT_MEMBERSHIP_STATUS_FILTER };
    const tokens = value
        .trim()
        .toLowerCase()
        .split(",")
        .map((token) => token.trim());
    if (tokens.includes("none")) {
        return {
            includeActive: false,
            includeWarning: false,
            includeExpired: false,
            includeLifetime: false,
            includeDisabled: false,
        };
    }
    return {
        includeActive: tokens.includes("active"),
        includeWarning: tokens.includes("warning"),
        includeExpired: tokens.includes("expired"),
        includeLifetime: tokens.includes("lifetime"),
        includeDisabled: tokens.includes("disabled"),
    };
}
