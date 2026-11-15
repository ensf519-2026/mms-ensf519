import { eq } from "drizzle-orm";

import type { StaticMember } from "$lib/static-directory";
import { schema } from "./db-schema.ts";
import type { AppDb } from "./db.ts";
import { listClients } from "./domain.ts";

/** Client codes of every member, used to enumerate static detail pages. */
export async function listClientCodes(db: AppDb): Promise<string[]> {
    const rows = await db
        .select({ code: schema.clients.clientCode })
        .from(schema.clients)
        .where(eq(schema.clients.clientType, "Member"));
    return rows.map((row) => row.code);
}

/** The complete directory snapshot that ships with the static build. */
export async function toStaticMembers(db: AppDb): Promise<StaticMember[]> {
    const { rows } = await listClients(db, {
        page: 1,
        limit: 10_000,
        membershipStatus: {
            includeActive: true,
            includeWarning: true,
            includeExpired: true,
            includeLifetime: true,
            includeDisabled: true,
        },
    });

    return rows.map((row) => ({
        id: row.id,
        clientCode: row.clientCode,
        clientType: row.clientType,
        membershipType: row.membershipType,
        displayName: row.displayName,
        chineseName: row.chineseName,
        englishName: row.englishName,
        lastPayment: row.lastPayment,
        lastMembershipYear: row.lastMembershipYear,
        status: row.status,
    }));
}
