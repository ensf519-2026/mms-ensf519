// Seed dataset shared by the local D1 setup (`bun run db:seed`) and the
// static build, which materialises the same rows into an in-memory SQLite
// database at build time.
import { buildChineseNameSearchIndex } from "./server/client-name-index.ts";
import {
    addBusinessDateDays,
    businessDateDaysBefore,
    currentBusinessYear,
    formatBusinessDateTime,
    todayBusinessDate,
} from "./local-date.ts";

function sqlText(value: string | number | null): string {
    if (value === null || value === undefined) return "NULL";
    if (typeof value === "number") return String(value);
    return `'${value.replace(/'/g, "''")}'`;
}

type SeedMember = {
    code: string;
    chineseName: string;
    firstName: string;
    lastName: string;
    englishName?: string;
    gender: "Male" | "Female";
    dob: string;
    tel: string;
    membershipType: "General" | "Lifetime";
    receiptYear: number | null;
    status: "active" | "disabled";
    community?: string;
};

const members: SeedMember[] = [
    { code: "SCSC0001", chineseName: "王伟", firstName: "Wei", lastName: "Wang", gender: "Male", dob: "1958-03-12", tel: "403-555-0101", membershipType: "General", receiptYear: 0, status: "active", community: "Bridgeland" },
    { code: "SCSC0002", chineseName: "李秀兰", firstName: "Xiulan", lastName: "Li", gender: "Female", dob: "1962-07-25", tel: "403-555-0102", membershipType: "General", receiptYear: 0, status: "active" },
    { code: "SCSC0003", chineseName: "张敏", firstName: "Min", lastName: "Zhang", gender: "Female", dob: "1970-11-02", tel: "403-555-0103", membershipType: "General", receiptYear: -1, status: "active" },
    { code: "SCSC0004", chineseName: "陈建国", firstName: "Jianguo", lastName: "Chen", gender: "Male", dob: "1955-01-30", tel: "403-555-0104", membershipType: "Lifetime", receiptYear: null, status: "active" },
    { code: "SCSC0005", chineseName: "刘静", firstName: "Jing", lastName: "Liu", gender: "Female", dob: "1985-05-18", tel: "403-555-0105", membershipType: "General", receiptYear: null, status: "active" },
    { code: "SCSC0006", chineseName: "赵强", firstName: "Qiang", lastName: "Zhao", gender: "Male", dob: "1968-09-09", tel: "403-555-0106", membershipType: "General", receiptYear: 0, status: "active" },
    { code: "SCSC0007", chineseName: "孙丽丽", firstName: "Lili", lastName: "Sun", gender: "Female", dob: "1990-04-14", tel: "403-555-0107", membershipType: "General", receiptYear: 0, status: "active" },
    { code: "SCSC0008", chineseName: "周军", firstName: "Jun", lastName: "Zhou", gender: "Male", dob: "1959-12-01", tel: "403-555-0108", membershipType: "General", receiptYear: -1, status: "active" },
    { code: "SCSC0009", chineseName: "吴秀英", firstName: "Xiuying", lastName: "Wu", gender: "Female", dob: "1963-06-21", tel: "403-555-0109", membershipType: "General", receiptYear: 0, status: "active" },
    { code: "SCSC0010", chineseName: "郑海涛", firstName: "Haitao", lastName: "Zheng", gender: "Male", dob: "1975-02-08", tel: "403-555-0110", membershipType: "General", receiptYear: null, status: "active" },
    { code: "SCSC0011", chineseName: "林美玲", firstName: "Meiling", lastName: "Lin", englishName: "May Lin", gender: "Female", dob: "1982-08-16", tel: "403-555-0111", membershipType: "General", receiptYear: 0, status: "disabled" },
    { code: "SCSC0012", chineseName: "黄志强", firstName: "Zhiqiang", lastName: "Huang", gender: "Male", dob: "1966-10-27", tel: "403-555-0112", membershipType: "General", receiptYear: 0, status: "active" },
    { code: "SCSC0013", chineseName: "马丽", firstName: "Li", lastName: "Ma", englishName: "Mary Ma", gender: "Female", dob: "1993-03-03", tel: "403-555-0113", membershipType: "General", receiptYear: 0, status: "active" },
    { code: "SCSC0014", chineseName: "高文彬", firstName: "Wenbin", lastName: "Gao", gender: "Male", dob: "1971-07-07", tel: "403-555-0114", membershipType: "General", receiptYear: -1, status: "active" },
];

const interestGroups = [
    { name: "合唱团 (Choir)", sort: 1 },
    { name: "舞蹈班 (Dance Class)", sort: 2 },
    { name: "太极拳 (Tai Chi)", sort: 3 },
    { name: "书法社 (Calligraphy)", sort: 4 },
    { name: "摄影俱乐部 (Photography Club)", sort: 5 },
];

// [groupIndex, memberIndex, daysAgo]
const attendancePlan: Array<[number, number, number]> = [
    [0, 0, 0], [0, 1, 0], [0, 5, 0], [0, 3, 0],
    [0, 0, 7], [0, 1, 7], [0, 7, 7],
    [1, 2, 0], [1, 4, 0], [1, 9, 0],
    [1, 2, 5], [1, 6, 5], [1, 11, 5], [1, 4, 12],
    [2, 3, 0], [2, 6, 0], [2, 8, 0], [2, 12, 0],
    [2, 3, 4], [2, 8, 4], [2, 5, 11], [2, 13, 11],
    [3, 7, 0], [3, 10, 0],
    [3, 1, 9], [3, 9, 9],
    [4, 11, 0],
    [4, 12, 6], [4, 0, 6],
];

const fsiiSurveyMemberCodes = ["SCSC0002", "SCSC0006", "SCSC0009"];

export type SeedData = {
    statements: string[];
    counts: {
        interestGroups: number;
        members: number;
        attendance: number;
        receipts: number;
        surveys: number;
    };
};

/**
 * Builds the demo dataset as SQL statements. `now` keeps the relative dates
 * (attendance "today", membership years) anchored to the moment of seeding.
 * `receiptYear: 0` means "current membership year", `-1` means "previous year".
 */
export function buildSeedData(now: Date = new Date()): SeedData {
    const nowDate = todayBusinessDate(now);
    const nowDateTime = formatBusinessDateTime(now);
    const thisYear = currentBusinessYear(now);
    const lastYear = thisYear - 1;

    const receiptYearOf = (member: SeedMember): number | null =>
        member.receiptYear === null ? null : thisYear + member.receiptYear;

    function clientInsert(member: SeedMember): string {
        const pinyinIndex = buildChineseNameSearchIndex(member.chineseName);
        const columns = [
            "client_code", "client_type", "membership_type", "registration_date",
            "first_name", "last_name", "english_name", "chinese_name",
            "chinese_name_pinyin", "chinese_name_pinyin_compact",
            "chinese_name_pinyin_initials", "chinese_name_pinyin_given_surname",
            "chinese_name_search_terms", "gender", "dob", "tel", "community",
            "status", "created_at", "updated_at",
        ];
        const values = [
            member.code, "Member", member.membershipType, `${thisYear}-01-15`,
            member.firstName, member.lastName, member.englishName ?? null, member.chineseName,
            pinyinIndex.pinyin, pinyinIndex.pinyinCompact,
            pinyinIndex.pinyinInitials, pinyinIndex.pinyinGivenSurname,
            pinyinIndex.searchTerms, member.gender, member.dob, member.tel, member.community ?? null,
            member.status, nowDateTime, nowDateTime,
        ];
        return `INSERT INTO clients (${columns.join(", ")}) VALUES (${values.map(sqlText).join(", ")})`;
    }

    function receiptInserts(): string[] {
        const statements: string[] = [];
        let sequence = 1;
        for (const member of members) {
            const year = receiptYearOf(member);
            if (year === null) continue;
            statements.push(`INSERT INTO receipts (receipt_no, payer_client_id, issue_date, membership_year, currency, amount, payment_type, payment_method, status, created_at, updated_at)
VALUES (${sqlText(`R${year}-${String(sequence).padStart(4, "0")}`)}, (SELECT id FROM clients WHERE client_code = ${sqlText(member.code)}), ${sqlText(`${year}-01-15`)}, ${year}, 'CAD', 20, 'Membership Fee', 'Cash', 'active', ${sqlText(nowDateTime)}, ${sqlText(nowDateTime)})`);
            sequence += 1;
        }
        return statements;
    }

    function attendanceInserts(): string[] {
        return attendancePlan.map(([groupIndex, memberIndex, daysAgo]) => {
            const group = interestGroups[groupIndex];
            const member = members[memberIndex];
            const date = daysAgo === 0 ? nowDate : businessDateDaysBefore(now, daysAgo);
            return `INSERT INTO attendance (interest_group_id, interest_group_name, client_id, client_code, attendance_date, attended_at, status, created_at, updated_at)
VALUES ((SELECT id FROM interest_groups WHERE name = ${sqlText(group.name)}), ${sqlText(group.name)}, (SELECT id FROM clients WHERE client_code = ${sqlText(member.code)}), ${sqlText(member.code)}, ${sqlText(date)}, ${sqlText(nowDateTime)}, 'active', ${sqlText(nowDateTime)}, ${sqlText(nowDateTime)})`;
        });
    }

    function fsiiInserts(): string[] {
        return fsiiSurveyMemberCodes.map((code, index) => `INSERT INTO fsii_survey_responses (client_id, survey_type, answered_date, questionnaire_version, answer_1, answer_2, answer_3, answer_4, answer_5, created_at)
VALUES ((SELECT id FROM clients WHERE client_code = ${sqlText(code)}), 'community_participation', ${sqlText(addBusinessDateDays(nowDate, -(index + 1)) ?? nowDate)}, 'seed-v1', 'Quite often', 'Occasionally', 'Rarely', 'Very often', 'Occasionally', ${sqlText(nowDateTime)})`);
    }

    const statements = [
        ...interestGroups.map((group) => `INSERT INTO interest_groups (name, status, created_at, updated_at) VALUES (${sqlText(group.name)}, 'active', ${sqlText(nowDateTime)}, ${sqlText(nowDateTime)})`),
        ...members.map(clientInsert),
        ...receiptInserts(),
        ...attendanceInserts(),
        ...fsiiInserts(),
    ];

    return {
        statements,
        counts: {
            interestGroups: interestGroups.length,
            members: members.length,
            attendance: attendancePlan.length,
            receipts: receiptInserts().length,
            surveys: fsiiSurveyMemberCodes.length,
        },
    };
}

export function buildSeedSql(now: Date = new Date()): string {
    return buildSeedData(now).statements.join(";\n") + ";";
}
