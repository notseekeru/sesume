export type DiffKind = "same" | "remove" | "add";

export interface DiffPart {
    kind: DiffKind;
    text: string;
}

export function wordDiff(before: string, after: string): DiffPart[] {
    const a = before.split(/(\s+)/).filter((part) => part !== "");
    const b = after.split(/(\s+)/).filter((part) => part !== "");
    const rows = a.length;
    const cols = b.length;
    const table: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
    for (let i = rows - 1; i >= 0; i -= 1) {
        for (let j = cols - 1; j >= 0; j -= 1) {
            table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
        }
    }
    const parts: DiffPart[] = [];
    const push = (kind: DiffKind, text: string) => {
        const last = parts[parts.length - 1];
        if (last && last.kind === kind) last.text += text;
        else parts.push({ kind, text });
    };
    let i = 0;
    let j = 0;
    while (i < rows && j < cols) {
        if (a[i] === b[j]) {
            push("same", a[i]);
            i += 1;
            j += 1;
        } else if (table[i + 1][j] >= table[i][j + 1]) {
            push("remove", a[i]);
            i += 1;
        } else {
            push("add", b[j]);
            j += 1;
        }
    }
    while (i < rows) {
        push("remove", a[i]);
        i += 1;
    }
    while (j < cols) {
        push("add", b[j]);
        j += 1;
    }
    return parts;
}

if (import.meta.env.DEV) {
    const before = "Built things fast";
    const after = "Built reliable things fast";
    const parts = wordDiff(before, after);
    const oldText = parts
        .filter((part) => part.kind !== "add")
        .map((part) => part.text)
        .join("");
    const newText = parts
        .filter((part) => part.kind !== "remove")
        .map((part) => part.text)
        .join("");
    if (oldText !== before || newText !== after) console.error("diff: self-check failed");
}
