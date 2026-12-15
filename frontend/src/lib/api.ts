const BASE = "/api";

export class ApiError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
    }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${BASE}${path}`, init);
    if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
        throw new ApiError(response.status, typeof body?.detail === "string" ? body.detail : `Request failed (${response.status}).`);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
}

export interface Account {
    email: string;
}

export const me = () => request<Account>("/auth/me");
export const logout = () => request<void>("/auth/logout", { method: "POST" });

// AI HERE: resumes move to the account, the reviews written for them do not: the server only stores a
// review it generated itself. Ceiling: a guest's review is dropped at the first sign-in. Upgrade path: an
// endpoint that accepts a client-held review once it can be tied to the text it graded.
async function adoptLocal(): Promise<void> {
    const mapped = new Map<string, string>();
    for (const folder of localFolderOrder(localFoldersRead())) {
        try {
            const created = await request<Folder>("/folders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: folder.name, parentId: folder.parent_id === null ? null : (mapped.get(folder.parent_id) ?? null) }) });
            mapped.set(folder.id, created.id);
        } catch {}
    }
    for (const row of localRead()) {
        const folderId = row.folder_id === null ? null : (mapped.get(row.folder_id) ?? null);
        try {
            await request<Resume>("/resumes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: row.name, text: row.text, folder_id: folderId }) });
        } catch {
            continue;
        }
        localWrite(localRead().filter((item) => item.id !== row.id));
    }
    const folders = localFoldersRead();
    const needed = new Set(localRead().map((row) => row.folder_id));
    localFoldersWrite(folders.filter((folder) => !mapped.has(folder.id) || needed.has(folder.id) || folders.some((child) => child.parent_id === folder.id)));
}

export async function login(email: string, password: string): Promise<Account> {
    const account = await request<Account>("/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    await adoptLocal();
    return account;
}

export async function register(email: string, password: string): Promise<Account> {
    const account = await request<Account>("/auth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    await adoptLocal();
    return account;
}

export interface Provider {
    baseUrl: string;
    model: string;
    key: string;
}

export const PROVIDER_MAX = { baseUrl: 500, model: 200, key: 500 };
const MAX_RESUMES = 50;

function cut(value: unknown, max: number): string {
    return typeof value === "string" ? value.trim().slice(0, max) : "";
}

interface StoredProvider {
    baseUrl: string;
    model: string;
    hasKey: boolean;
}

let provider: Provider = { baseUrl: "", model: "", key: "" };
let kept = false;

export const currentProvider = (): Provider => provider;
export const keyOnServer = (): boolean => kept;

export async function loadProvider(): Promise<void> {
    provider = { baseUrl: "", model: "", key: "" };
    kept = false;
    if (!(await signedIn())) return;
    try {
        const got = await request<StoredProvider>("/provider");
        provider = { baseUrl: got.baseUrl, model: got.model, key: "" };
        kept = got.hasKey;
    } catch {
        return;
    }
}

export async function saveProvider(next: Provider): Promise<void> {
    provider = { baseUrl: cut(next.baseUrl, PROVIDER_MAX.baseUrl), model: cut(next.model, PROVIDER_MAX.model), key: cut(next.key, PROVIDER_MAX.key) };
    if (!(await signedIn())) return;
    try {
        const got = await request<StoredProvider>("/provider", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(provider) });
        provider = { baseUrl: got.baseUrl, model: got.model, key: "" };
        kept = got.hasKey;
    } catch {
        return;
    }
}

function llmHeaders(): Record<string, string> {
    return {
        ...(provider.baseUrl ? { "x-llm-base-url": provider.baseUrl } : {}),
        ...(provider.model ? { "x-llm-model": provider.model } : {}),
        ...(provider.key ? { "x-llm-key": provider.key } : {}),
    };
}

export interface ResumeSummary {
    id: string;
    name: string;
    folder_id: string | null;
    created_at: string;
    updated_at: string;
}

export interface Folder {
    id: string;
    name: string;
    parent_id: string | null;
    created_at: string;
    updated_at: string;
}

export interface FolderInput {
    name: string;
    parentId?: string | null;
}

export interface Resume extends ResumeSummary {
    text: string;
}

export interface ResumeExtract {
    text: string;
    pages: number;
    truncated: boolean;
}

export interface ReviewLevel {
    level: string;
    call: string;
    thinks: string;
    move: string;
}

export interface ReviewSection {
    name: string;
    call: string;
    note: string;
}

export interface ReviewRewrite {
    source: string;
    rewrite: string;
}

export interface ReviewLine {
    text: string;
    call: "weak" | "safe" | "strong";
}

export interface ResumeReview {
    verdict: string;
    levels: ReviewLevel[];
    sections: ReviewSection[];
    rewrites: ReviewRewrite[];
    lines: ReviewLine[];
    reads_at: string | null;
    stale: boolean;
    created_at: string;
}

export interface ReviewStatus {
    status: "queued" | "done" | "failed";
    error: string | null;
}

const REVIEW_POLL = 1500;
const REVIEW_WAIT = 90_000;

let account: boolean | null = null;
let settle: (value: boolean) => void = () => undefined;
const sessionReady = new Promise<boolean>((resolve) => {
    settle = resolve;
});

export function setAccount(email: string | null): void {
    account = email !== null;
    settle(account);
}

const signedIn = () => (account === null ? sessionReady : Promise.resolve(account));

interface LocalResume {
    id: string;
    name: string;
    text: string;
    folder_id: string | null;
    reviewed: string | null;
    review: ResumeReview | null;
    created_at: string;
    updated_at: string;
}

const LOCAL_KEY = "sesume.resumes";

function localRead(): LocalResume[] {
    try {
        const raw = localStorage.getItem(LOCAL_KEY);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        if (!Array.isArray(parsed)) return [];
        const folderIds = new Set(localFoldersRead().map((folder) => folder.id));
        return (parsed as LocalResume[]).map((row) => ({ ...row, folder_id: typeof row.folder_id === "string" && folderIds.has(row.folder_id) ? row.folder_id : null }));
    } catch {
        return [];
    }
}

function localWrite(rows: LocalResume[]): void {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(rows));
}

function localFind(id: string): LocalResume {
    const row = localRead().find((item) => item.id === id);
    if (!row) throw new ApiError(404, "Resume not found");
    return row;
}

function localSummary(row: LocalResume): ResumeSummary {
    return { id: row.id, name: row.name, folder_id: row.folder_id, created_at: row.created_at, updated_at: row.updated_at };
}

function localResume(row: LocalResume): Resume {
    return { ...localSummary(row), text: row.text };
}

function localSave(row: LocalResume): Resume {
    const rows = localRead();
    localWrite(rows.some((item) => item.id === row.id) ? rows.map((item) => (item.id === row.id ? row : item)) : [row, ...rows]);
    return localResume(row);
}

function uid(): string {
    return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const FOLDER_KEY = "sesume.folders";
const FOLDER_CAP = 20;
export const FOLDER_NAME_MAX = 80;
const FOLDER_DEPTH = 4;

function localFoldersRead(): Folder[] {
    try {
        const raw = localStorage.getItem(FOLDER_KEY);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        return Array.isArray(parsed) ? (parsed as Folder[]) : [];
    } catch {
        return [];
    }
}

function localFoldersWrite(rows: Folder[]): void {
    localStorage.setItem(FOLDER_KEY, JSON.stringify(rows));
}

function cleanFolderName(raw: unknown): string {
    const name = typeof raw === "string" ? raw.trim() : "";
    const length = [...name].length;
    if (length < 1 || length > FOLDER_NAME_MAX) throw new ApiError(422, `A folder name needs 1 to ${FOLDER_NAME_MAX} characters.`);
    return name;
}

function folderChain(folders: Folder[], id: string): string[] {
    const map = new Map(folders.map((folder) => [folder.id, folder]));
    const chain: string[] = [];
    const seen = new Set<string>();
    let current: string | null = id;
    while (current !== null && !seen.has(current)) {
        seen.add(current);
        const folder = map.get(current);
        if (!folder) break;
        chain.push(folder.id);
        current = folder.parent_id;
    }
    return chain;
}

function folderDepth(folders: Folder[], id: string): number {
    return folderChain(folders, id).length;
}

function folderHeight(folders: Folder[], id: string): number {
    const children = folders.filter((folder) => folder.parent_id === id);
    if (children.length === 0) return 1;
    return 1 + Math.max(...children.map((child) => folderHeight(folders, child.id)));
}

function siblingNameTaken(folders: Folder[], name: string, parentId: string | null, exceptId?: string): boolean {
    return folders.some((folder) => folder.id !== exceptId && folder.parent_id === parentId && folder.name.toLowerCase() === name.toLowerCase());
}

function localFolderOrder(folders: Folder[]): Folder[] {
    return [...folders].sort((a, b) => folderDepth(folders, a.id) - folderDepth(folders, b.id));
}

function localFolderRef(raw: string | null | undefined): string | null {
    if (raw === null || raw === undefined) return null;
    if (!localFoldersRead().some((folder) => folder.id === raw)) throw new ApiError(404, "Folder not found");
    return raw;
}

if (import.meta.env.DEV) {
    const sample: Folder[] = [
        { id: "a", name: "A", parent_id: null, created_at: "", updated_at: "" },
        { id: "b", name: "B", parent_id: "a", created_at: "", updated_at: "" },
        { id: "c", name: "C", parent_id: "b", created_at: "", updated_at: "" },
    ];
    const checks = [
        folderChain(sample, "c").join("/") === "c/b/a",
        folderDepth(sample, "c") === 3,
        folderHeight(sample, "a") === 3,
        siblingNameTaken(sample, "b", "a") && !siblingNameTaken(sample, "b", "a", "b"),
        localFolderOrder([sample[2], sample[1], sample[0]])
            .map((folder) => folder.id)
            .join("") === "abc",
    ];
    if (checks.includes(false)) console.error("api: self-check failed");
}

export async function listResumes(): Promise<ResumeSummary[]> {
    if (await signedIn()) return request<ResumeSummary[]>("/resumes");
    return localRead().map(localSummary);
}

export async function getResume(id: string): Promise<Resume> {
    if (await signedIn()) return request<Resume>(`/resumes/${id}`);
    return localResume(localFind(id));
}

export async function extractResume(file: File): Promise<ResumeExtract> {
    const form = new FormData();
    form.append("file", file);
    return request<ResumeExtract>("/resumes/extract", { method: "POST", body: form });
}

export async function createResume(input: { name: string; text: string; folder_id?: string | null }): Promise<Resume> {
    if (await signedIn()) return request<Resume>("/resumes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
    const folderId = localFolderRef(input.folder_id);
    if (localRead().length >= MAX_RESUMES) throw new ApiError(409, `You have ${MAX_RESUMES} resumes. Delete one to make room.`);
    const now = new Date().toISOString();
    return localSave({ id: uid(), name: input.name, text: input.text, folder_id: folderId, reviewed: null, review: null, created_at: now, updated_at: now });
}

export async function updateResume(id: string, input: { name: string; text: string; folder_id?: string | null }): Promise<Resume> {
    if (await signedIn()) return request<Resume>(`/resumes/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
    const folderId = localFolderRef(input.folder_id);
    return localSave({ ...localFind(id), name: input.name, text: input.text, folder_id: folderId, updated_at: new Date().toISOString() });
}

export async function listFolders(): Promise<Folder[]> {
    if (await signedIn()) return request<Folder[]>("/folders");
    return localFoldersRead();
}

export async function createFolder(input: FolderInput): Promise<Folder> {
    if (await signedIn()) return request<Folder>("/folders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: input.name, parentId: input.parentId ?? null }) });
    const name = cleanFolderName(input.name);
    const parentId = input.parentId ?? null;
    const folders = localFoldersRead();
    if (parentId !== null) {
        if (!folders.some((folder) => folder.id === parentId)) throw new ApiError(404, "Parent folder not found");
        if (folderDepth(folders, parentId) >= FOLDER_DEPTH) throw new ApiError(422, `Folders can only go ${FOLDER_DEPTH} levels deep.`);
    }
    if (folders.length >= FOLDER_CAP) throw new ApiError(409, `You have ${FOLDER_CAP} folders. Delete one to make room.`);
    if (siblingNameTaken(folders, name, parentId)) throw new ApiError(409, "A folder with that name already exists here.");
    const now = new Date().toISOString();
    const created: Folder = { id: uid(), name, parent_id: parentId, created_at: now, updated_at: now };
    localFoldersWrite([...folders, created]);
    return created;
}

export async function updateFolder(id: string, input: Partial<FolderInput>): Promise<Folder> {
    if (await signedIn()) return request<Folder>(`/folders/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
    const folders = localFoldersRead();
    const existing = folders.find((folder) => folder.id === id);
    if (!existing) throw new ApiError(404, "Folder not found");
    const name = Object.hasOwn(input, "name") ? cleanFolderName(input.name) : existing.name;
    const parentId = Object.hasOwn(input, "parentId") ? (input.parentId ?? null) : existing.parent_id;
    if (parentId !== null) {
        if (!folders.some((folder) => folder.id === parentId)) throw new ApiError(404, "Parent folder not found");
        const chain = folderChain(folders, parentId);
        if (chain.includes(id)) throw new ApiError(422, "A folder cannot move inside itself.");
        if (chain.length + folderHeight(folders, id) > FOLDER_DEPTH) throw new ApiError(422, `Folders can only go ${FOLDER_DEPTH} levels deep.`);
    }
    if (siblingNameTaken(folders, name, parentId, id)) throw new ApiError(409, "A folder with that name already exists here.");
    const updated: Folder = { ...existing, name, parent_id: parentId, updated_at: new Date().toISOString() };
    localFoldersWrite(folders.map((folder) => (folder.id === id ? updated : folder)));
    return updated;
}

export async function deleteFolder(id: string): Promise<void> {
    if (await signedIn()) return request<void>(`/folders/${id}`, { method: "DELETE" });
    const folders = localFoldersRead();
    const folder = folders.find((item) => item.id === id);
    if (!folder) throw new ApiError(404, "Folder not found");
    const parentId = folder.parent_id;
    const now = new Date().toISOString();
    localFoldersWrite(folders.filter((item) => item.id !== id).map((item) => (item.parent_id === id ? { ...item, parent_id: parentId, updated_at: now } : item)));
    localWrite(localRead().map((row) => (row.folder_id === id ? { ...row, folder_id: parentId, updated_at: now } : row)));
}

export async function deleteResume(id: string): Promise<void> {
    if (await signedIn()) return request<void>(`/resumes/${id}`, { method: "DELETE" });
    localWrite(localRead().filter((item) => item.id !== id));
}

export async function getResumeReview(id: string): Promise<ResumeReview | null> {
    if (await signedIn()) {
        const got = await request<ResumeReview | ReviewStatus | null>(`/resumes/${id}/review`);
        return got !== null && "levels" in got ? got : null;
    }
    const row = localFind(id);
    return row.review === null ? null : { ...row.review, stale: row.reviewed !== row.text };
}

export async function reviewResume(id: string): Promise<ResumeReview> {
    if (!(await signedIn())) {
        const row = localFind(id);
        const review = await request<ResumeReview>("/review", { method: "POST", headers: { "content-type": "application/json", ...llmHeaders() }, body: JSON.stringify({ text: row.text }) });
        localSave({ ...row, review, reviewed: row.text });
        return review;
    }
    const first = await request<ResumeReview | ReviewStatus>(`/resumes/${id}/review`, { method: "POST", headers: llmHeaders() });
    if ("levels" in first) return first;
    for (let waited = 0; waited < REVIEW_WAIT; waited += REVIEW_POLL) {
        await new Promise((resolve) => setTimeout(resolve, REVIEW_POLL));
        const next = await request<ResumeReview | ReviewStatus | null>(`/resumes/${id}/review`);
        if (next === null) throw new ApiError(502, "The review went missing before it finished.");
        if ("levels" in next) return next;
        if (next.status === "failed") throw new ApiError(502, next.error ?? "The review failed.");
    }
    throw new ApiError(504, "The review is still running. Reload in a moment.");
}

export async function retryRewrite(id: string, source: string): Promise<ResumeReview> {
    if (await signedIn()) return request<ResumeReview>(`/resumes/${id}/review/rewrite`, { method: "POST", headers: { "content-type": "application/json", ...llmHeaders() }, body: JSON.stringify({ source }) });
    const row = localFind(id);
    if (row.review === null) throw new ApiError(409, "Review this resume first: there is no edit to retry.");
    const got = await request<ReviewRewrite>("/review/rewrite", { method: "POST", headers: { "content-type": "application/json", ...llmHeaders() }, body: JSON.stringify({ text: row.text, source }) });
    const review = { ...row.review, rewrites: [got, ...row.review.rewrites.filter((item) => item.source !== source)] };
    localSave({ ...row, review });
    return review;
}

export async function compileLatex(text: string): Promise<Blob> {
    const response = await fetch(`${BASE}/resumes/preview`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
    });
    if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
        throw new ApiError(response.status, typeof body?.detail === "string" ? body.detail : "Could not compile this document.");
    }
    return response.blob();
}
