import { queryOptions } from "@tanstack/react-query";
import { ApiError, getResume, getResumeReview, listFolders, listResumes, me, setAccount } from "./api";

export const queryKeys = {
    session: ["session"] as const,
    resumes: ["resumes"] as const,
    resume: (id: string) => ["resume", id] as const,
    resumeReview: (id: string) => ["resumeReview", id] as const,
    folders: ["folders"] as const,
};

export interface Session {
    email: string | null;
    offline: boolean;
}

export const sessionQueryOptions = queryOptions({
    queryKey: queryKeys.session,
    queryFn: async (): Promise<Session> => {
        try {
            const account = await me();
            setAccount(account.email);
            return { email: account.email, offline: false };
        } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
                setAccount(null);
                return { email: null, offline: false };
            }
            setAccount("");
            return { email: null, offline: true };
        }
    },
});

export const resumesQueryOptions = queryOptions({ queryKey: queryKeys.resumes, queryFn: listResumes });
export const foldersQueryOptions = queryOptions({ queryKey: queryKeys.folders, queryFn: listFolders });
export const resumeQueryOptions = (id: string) => queryOptions({ queryKey: queryKeys.resume(id), queryFn: () => getResume(id) });
export const resumeReviewQueryOptions = (id: string) => queryOptions({ queryKey: queryKeys.resumeReview(id), queryFn: () => getResumeReview(id) });
