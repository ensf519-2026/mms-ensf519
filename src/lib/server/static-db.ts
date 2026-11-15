// Build-time replacement for the Cloudflare D1 binding.
//
// The static build has no Workers runtime, but every `load` function talks to
// D1 through `getDb(platform)`. This module exposes an in-memory SQLite
// database that speaks the small part of the D1Database API drizzle uses, so
// the existing server code can run unchanged while SvelteKit prerenders pages.
//
// It is only activated when `MMS_STATIC_BUILD=1` (set by `bun run build`).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { buildSeedData } from "../seed-data.ts";

type SqliteValue = string | number | bigint | Uint8Array | null;

function toSqliteValue(value: unknown): SqliteValue {
    if (value === undefined || value === null) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    if (value instanceof Date) return value.toISOString();
    return value as SqliteValue;
}

function resolveSchemaPath(): string {
    const candidates = [
        join(process.cwd(), "schema.sql"),
        join(process.cwd(), "..", "schema.sql"),
        new URL("../../../schema.sql", import.meta.url).pathname,
    ];
    for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate;
    }
    throw new Error(`static-db: schema.sql not found (tried ${candidates.join(", ")})`);
}

class StaticD1Statement {
    private readonly database: DatabaseSync;
    private readonly query: string;
    private readonly params: SqliteValue[];

    constructor(database: DatabaseSync, query: string, params: SqliteValue[] = []) {
        this.database = database;
        this.query = query;
        this.params = params;
    }

    bind(...params: unknown[]): StaticD1Statement {
        return new StaticD1Statement(this.database, this.query, params.map(toSqliteValue));
    }

    async all<T = Record<string, unknown>>() {
        const results = this.database.prepare(this.query).all(...this.params) as T[];
        return { results, success: true, meta: {} };
    }

    async first<T = Record<string, unknown>>(column?: string) {
        const row = this.database.prepare(this.query).get(...this.params) as
            | Record<string, unknown>
            | undefined;
        if (!row) return null;
        if (column) return (row[column] ?? null) as T;
        return row as T;
    }

    async raw<T = unknown[]>(options?: { columnNames?: boolean }) {
        const rows = this.database.prepare(this.query).all(...this.params) as Record<string, unknown>[];
        if (options?.columnNames) {
            const columnNames = rows.length > 0 ? Object.keys(rows[0]) : [];
            return [columnNames, ...rows.map((row) => Object.values(row))] as T;
        }
        return rows.map((row) => Object.values(row)) as T;
    }

    async run() {
        const info = this.database.prepare(this.query).run(...this.params);
        return {
            results: [],
            success: true,
            meta: {
                last_row_id: Number(info.lastInsertRowid ?? 0),
                changes: Number(info.changes ?? 0),
            },
        };
    }
}

class StaticD1Database {
    private readonly database: DatabaseSync;

    constructor(database: DatabaseSync) {
        this.database = database;
    }

    prepare(query: string): StaticD1Statement {
        return new StaticD1Statement(this.database, query);
    }

    async batch(statements: StaticD1Statement[]) {
        const results = [];
        for (const statement of statements) {
            results.push(await statement.all());
        }
        return results;
    }

    async exec(query: string) {
        const started = Date.now();
        this.database.exec(query);
        return { count: 0, duration: Date.now() - started };
    }
}

let cachedDatabase: StaticD1Database | null = null;

/** In-memory SQLite materialised from schema.sql + the demo seed. */
export function createStaticDatabase(): StaticD1Database {
    const database = new DatabaseSync(":memory:");
    database.exec(readFileSync(resolveSchemaPath(), "utf8"));
    for (const statement of buildSeedData().statements) {
        database.exec(statement);
    }
    return new StaticD1Database(database);
}

export function getStaticD1Database(): StaticD1Database {
    cachedDatabase ??= createStaticDatabase();
    return cachedDatabase;
}

/**
 * The project no longer runs a Workers runtime, so the snapshot is the default
 * data source. Set `MMS_STATIC_BUILD=0` to fall back to a real D1 binding.
 */
export function isStaticBuild(): boolean {
    return process.env.MMS_STATIC_BUILD !== "0";
}
