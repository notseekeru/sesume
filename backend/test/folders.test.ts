import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { after, beforeEach, test } from "node:test";
import { Client } from "pg";

process.env.AUTH_SECRET = "test-secret-not-a-real-one";
process.env.DATA_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.RATE_LIMIT = "1000";

async function applyMigrations(client: Client): Promise<void> {
    const dir = new URL("../migrations/", import.meta.url);
    const files = (await readdir(dir)).filter((name) => name.endsWith(".js")).sort();
    for (const file of files) {
        const migration = (await import(new URL(file, dir).href)) as { up: (pgm: { sql: (text: string) => void }) => void | Promise<void> };
        const pending: Promise<unknown>[] = [];
        await migration.up({
            sql: (text) => {
                pending.push(client.query(text));
            },
        });
        await Promise.all(pending);
    }
}

const baseUrl = process.env.DATABASE_URL ?? "";
const schema = `folders_test_${process.pid}_${Date.now()}`;
const admin = new Client({ connectionString: baseUrl || "postgresql://test:test@127.0.0.1:1/test", connectionTimeoutMillis: 1000 });
let adminReady = false;
let skip: string | false = "Postgres is not reachable";

if (baseUrl !== "") {
    try {
        await admin.connect();
        adminReady = true;
        skip = false;
    } catch {
        skip = "Postgres is not reachable";
    }
}

if (!skip) {
    await admin.query(`CREATE SCHEMA ${schema}`);
    const url = new URL(baseUrl);
    url.searchParams.set("options", `-c search_path=${schema}`);
    process.env.DATABASE_URL = url.toString();
    const setup = new Client({ connectionString: process.env.DATABASE_URL });
    try {
        await setup.connect();
        await applyMigrations(setup);
    } catch (error) {
        await setup.end().catch(() => undefined);
        await admin.query(`DROP SCHEMA ${schema} CASCADE`).catch(() => undefined);
        await admin.end().catch(() => undefined);
        throw error;
    }
    await setup.end();
} else {
    process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test";
}

const { app } = await import("../src/index.js");
const { pool } = await import("../src/db.js");
const { mintToken } = await import("../src/auth.js");

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";

interface Folder {
    id: string;
    name: string;
    parent_id: string | null;
    created_at: string;
    updated_at: string;
}

interface Resume {
    id: string;
    name: string;
    folder_id: string | null;
    created_at: string;
    updated_at: string;
    text?: string;
}

const session = (userId: string) => ({ cookie: `sesume_session=${mintToken(userId)}` });

function api(method: string, path: string, userId: string, payload?: unknown) {
    const headers: Record<string, string> = { ...session(userId) };
    if (payload !== undefined) headers["content-type"] = "application/json";
    return app.request(`/api${path}`, { method, headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
}

async function createFolder(userId: string, name: string, parentId?: string | null): Promise<Folder> {
    const response = await api("POST", "/folders", userId, parentId === undefined ? { name } : { name, parentId });
    assert.equal(response.status, 201);
    return (await response.json()) as Folder;
}

async function createResume(userId: string, name: string, text: string, folderId?: string | null): Promise<Resume> {
    const response = await api("POST", "/resumes", userId, folderId === undefined ? { name, text } : { name, text, folder_id: folderId });
    assert.equal(response.status, 201);
    return (await response.json()) as Resume;
}

async function foldersOf(userId: string): Promise<Folder[]> {
    const response = await api("GET", "/folders", userId);
    assert.equal(response.status, 200);
    return (await response.json()) as Folder[];
}

async function resumesOf(userId: string): Promise<Resume[]> {
    const response = await api("GET", "/resumes", userId);
    assert.equal(response.status, 200);
    return (await response.json()) as Resume[];
}

beforeEach(async () => {
    if (skip) return;
    await pool.query("TRUNCATE users, folders, resumes CASCADE");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3), ($4, $5, $6)", [USER_A, "a@example.com", "x".repeat(30), USER_B, "b@example.com", "x".repeat(30)]);
});

after(async () => {
    await pool.end();
    if (adminReady) {
        if (!skip) await admin.query(`DROP SCHEMA ${schema} CASCADE`).catch(() => undefined);
        await admin.end().catch(() => undefined);
    }
});

test("folders are created, nested, listed, and require a session", { skip }, async () => {
    assert.equal((await app.request("/api/folders")).status, 401);
    const root = await createFolder(USER_A, " Work ");
    assert.deepEqual(Object.keys(root).sort(), ["created_at", "id", "name", "parent_id", "updated_at"]);
    assert.equal(root.name, "Work");
    assert.equal(root.parent_id, null);
    const child = await createFolder(USER_A, "Applications", root.id);
    assert.equal(child.parent_id, root.id);
    const all = await foldersOf(USER_A);
    assert.equal(all.length, 2);
    assert.equal(all.find((item) => item.id === root.id)?.name, "Work");
    assert.equal(all.find((item) => item.id === child.id)?.parent_id, root.id);
});

test("a folder can be renamed, moved and returned to the root", { skip }, async () => {
    const alpha = await createFolder(USER_A, "Alpha");
    const beta = await createFolder(USER_A, "Beta");
    const child = await createFolder(USER_A, "Child", alpha.id);
    let response = await api("PUT", `/folders/${child.id}`, USER_A, { name: "Renamed" });
    assert.equal(response.status, 200);
    let got = (await response.json()) as Folder;
    assert.equal(got.name, "Renamed");
    assert.equal(got.parent_id, alpha.id);
    response = await api("PUT", `/folders/${child.id}`, USER_A, { parentId: beta.id });
    assert.equal(response.status, 200);
    got = (await response.json()) as Folder;
    assert.equal(got.name, "Renamed");
    assert.equal(got.parent_id, beta.id);
    response = await api("PUT", `/folders/${child.id}`, USER_A, { parentId: null });
    assert.equal(response.status, 200);
    got = (await response.json()) as Folder;
    assert.equal(got.parent_id, null);
    assert.equal(got.name, "Renamed");
});

test("folder names are unique per parent without regard to case", { skip }, async () => {
    const work = await createFolder(USER_A, "Work");
    for (const name of ["work", "WORK"]) {
        const response = await api("POST", "/folders", USER_A, { name });
        assert.equal(response.status, 409);
    }
    const other = await createFolder(USER_A, "Other");
    assert.equal((await api("PUT", `/folders/${other.id}`, USER_A, { name: "wOrK" })).status, 409);
    await createFolder(USER_A, "Work", work.id);
    await createFolder(USER_A, "Work", other.id);
});

test("folder names, nesting depth and cycles are bounded", { skip }, async () => {
    assert.equal((await api("POST", "/folders", USER_A, { name: "x".repeat(81) })).status, 422);
    assert.equal((await api("POST", "/folders", USER_A, { name: "   " })).status, 422);
    const level1 = await createFolder(USER_A, "x".repeat(80));
    const level2 = await createFolder(USER_A, "Level 2", level1.id);
    const level3 = await createFolder(USER_A, "Level 3", level2.id);
    const level4 = await createFolder(USER_A, "Level 4", level3.id);
    assert.equal((await api("POST", "/folders", USER_A, { name: "Level 5", parentId: level4.id })).status, 422);
    assert.equal((await api("PUT", `/folders/${level1.id}`, USER_A, { parentId: level4.id })).status, 422);
    assert.equal((await api("PUT", `/folders/${level1.id}`, USER_A, { parentId: level1.id })).status, 422);
    const branch = await createFolder(USER_A, "Branch");
    await createFolder(USER_A, "Branch Child", branch.id);
    assert.equal((await api("PUT", `/folders/${branch.id}`, USER_A, { parentId: level3.id })).status, 422);
});

test("a user can hold at most 20 folders", { skip }, async () => {
    for (let index = 0; index < 20; index += 1) await createFolder(USER_A, `Folder ${index}`);
    assert.equal((await api("POST", "/folders", USER_A, { name: "Folder 20" })).status, 409);
});

test("a user cannot touch another user's folders or assign a foreign folder", { skip }, async () => {
    const privateFolder = await createFolder(USER_A, "Private");
    await createFolder(USER_B, "Own");
    const ownResume = await createResume(USER_B, "Own resume", "body");
    assert.deepEqual(
        (await foldersOf(USER_B)).map((item) => item.name),
        ["Own"],
    );
    assert.equal((await api("PUT", `/folders/${privateFolder.id}`, USER_B, { name: "Hacked" })).status, 404);
    assert.equal((await api("DELETE", `/folders/${privateFolder.id}`, USER_B)).status, 404);
    assert.equal((await api("POST", "/folders", USER_B, { name: "Child", parentId: privateFolder.id })).status, 404);
    assert.equal((await api("POST", "/resumes", USER_B, { name: "Foreign", text: "body", folder_id: privateFolder.id })).status, 404);
    assert.equal((await api("PUT", `/resumes/${ownResume.id}`, USER_B, { name: "Own resume", text: "body", folder_id: privateFolder.id })).status, 404);
    assert.equal((await foldersOf(USER_A)).find((item) => item.id === privateFolder.id)?.name, "Private");
    assert.equal((await resumesOf(USER_B)).length, 1);
    const resume = (await (await api("GET", `/resumes/${ownResume.id}`, USER_B)).json()) as Resume;
    assert.equal(resume.folder_id, null);
});

test("resumes accept, return and clear folder assignments", { skip }, async () => {
    const folder = await createFolder(USER_A, "Target");
    const created = await createResume(USER_A, "C:\\fake\\My Resume.pdf", "hello", folder.id);
    assert.equal(created.folder_id, folder.id);
    assert.equal(created.name, "My Resume");
    const missing = await createResume(USER_A, "Root missing", "hello");
    const explicit = await createResume(USER_A, "Root null", "hello", null);
    assert.equal(missing.folder_id, null);
    assert.equal(explicit.folder_id, null);
    const list = await resumesOf(USER_A);
    assert.equal(list.find((item) => item.id === created.id)?.folder_id, folder.id);
    assert.equal(list.find((item) => item.id === missing.id)?.folder_id, null);
    let response = await api("GET", `/resumes/${created.id}`, USER_A);
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as Resume).folder_id, folder.id);
    response = await api("PUT", `/resumes/${missing.id}`, USER_A, { name: "Root missing", text: "hello", folder_id: folder.id });
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as Resume).folder_id, folder.id);
    response = await api("PUT", `/resumes/${missing.id}`, USER_A, { name: "Root missing", text: "hello", folder_id: null });
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as Resume).folder_id, null);
    response = await api("PUT", `/resumes/${missing.id}`, USER_A, { name: "Root missing", text: "hello", folder_id: folder.id });
    assert.equal(response.status, 200);
    response = await api("PUT", `/resumes/${missing.id}`, USER_A, { name: "Root missing", text: "hello" });
    assert.equal(response.status, 200);
    assert.equal(((await response.json()) as Resume).folder_id, null);
});

test("deleting a folder moves its children and resumes to its parent", { skip }, async () => {
    const top = await createFolder(USER_A, "Top");
    const middle = await createFolder(USER_A, "Middle", top.id);
    const leaf = await createFolder(USER_A, "Leaf", middle.id);
    const sibling = await createFolder(USER_A, "Sibling", middle.id);
    const resume = await createResume(USER_A, "Middle resume", "body", middle.id);
    const leafResume = await createResume(USER_A, "Leaf resume", "body", leaf.id);
    assert.equal((await api("DELETE", `/folders/${middle.id}`, USER_A)).status, 204);
    const folders = await foldersOf(USER_A);
    assert.equal(
        folders.some((item) => item.id === middle.id),
        false,
    );
    assert.equal(folders.find((item) => item.id === leaf.id)?.parent_id, top.id);
    assert.equal(folders.find((item) => item.id === sibling.id)?.parent_id, top.id);
    let resumes = await resumesOf(USER_A);
    assert.equal(resumes.find((item) => item.id === resume.id)?.folder_id, top.id);
    assert.equal(resumes.find((item) => item.id === leafResume.id)?.folder_id, leaf.id);
    assert.equal((await api("DELETE", `/folders/${top.id}`, USER_A)).status, 204);
    const after = await foldersOf(USER_A);
    assert.equal(after.find((item) => item.id === leaf.id)?.parent_id, null);
    assert.equal(after.find((item) => item.id === sibling.id)?.parent_id, null);
    resumes = await resumesOf(USER_A);
    assert.equal(resumes.find((item) => item.id === resume.id)?.folder_id, null);
    assert.equal(resumes.find((item) => item.id === leafResume.id)?.folder_id, leaf.id);
});

test("a folder delete that would collide with a sibling is rolled back", { skip }, async () => {
    const parent = await createFolder(USER_A, "Parent");
    await createFolder(USER_A, "Same", parent.id);
    const doomed = await createFolder(USER_A, "Doomed", parent.id);
    const child = await createFolder(USER_A, "Same", doomed.id);
    const resume = await createResume(USER_A, "Inside doomed", "body", doomed.id);
    assert.equal((await api("DELETE", `/folders/${doomed.id}`, USER_A)).status, 409);
    const folders = await foldersOf(USER_A);
    assert.equal(folders.find((item) => item.id === doomed.id)?.parent_id, parent.id);
    assert.equal(folders.find((item) => item.id === child.id)?.parent_id, doomed.id);
    assert.equal((await resumesOf(USER_A)).find((item) => item.id === resume.id)?.folder_id, doomed.id);
});
