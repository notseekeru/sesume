export type HighlightKind = "action" | "hard" | "soft" | "metric" | "achievement";

export interface HighlightSpan {
    kind: HighlightKind;
    start: number;
    end: number;
}

export interface HighlightRect {
    kind: HighlightKind;
    left: number;
    top: number;
    width: number;
    height: number;
}

export interface PdfTextItem {
    str: string;
    width: number;
    transform: number[];
    fontName?: string;
}

interface PdfTextStyle {
    fontFamily?: string;
}

export const HIGHLIGHT_HINT = "Highlight keywords: action words, hard skills & tools, soft skills, metrics, achievements";

const PRIORITY: Record<HighlightKind, number> = { hard: 4, soft: 3, metric: 2, action: 1, achievement: 0 };

// AI HERE: categories come from local dictionaries and patterns. Ceiling: an unusual skill name or a phrase
// outside the lists goes unmarked. Upgrade path: let the reviewer provider return spans in this same shape.
const HARD_TERMS = `
artificial intelligence
machine learning
deep learning
computer vision
natural language processing
distributed systems
system design
data structures
algorithms
data pipelines
data engineering
data modeling
data analysis
data visualization
data warehouse
data warehouses
message queues
event driven
microservices
microservice
full stack
accelerated computing
ai infrastructure
ai data centers
data centers
computer graphics
computer science
autonomous driving
embedded systems
operating systems
github actions
google cloud
power bi
ci/cd
REST
Go
ai
ml
llm
llms
nlp
api
apis
sdk
gpu
gpus
cpu
cpus
tpu
cuda
tensorrt
pytorch
tensorflow
keras
scikit-learn
pandas
numpy
spark
hadoop
airflow
dbt
snowflake
databricks
bigquery
redshift
postgresql
postgres
mysql
sqlite
mongodb
redis
cassandra
dynamodb
elasticsearch
kafka
rabbitmq
neo4j
oracle
aws
azure
gcp
docker
kubernetes
terraform
ansible
jenkins
gitlab
nginx
linux
unix
git
helm
prometheus
grafana
cloudformation
lambda
s3
ec2
rds
vercel
cloudflare
javascript
typescript
python
java
kotlin
swift
golang
rust
c++
c#
ruby
php
scala
elixir
haskell
lua
matlab
sql
html
css
sass
bash
powershell
latex
react
next.js
vue
nuxt
angular
svelte
node.js
express.js
nestjs
django
flask
fastapi
rails
spring
.net
jquery
redux
tailwind
graphql
grpc
webgl
webrtc
three.js
d3.js
devops
sre
serverless
observability
security
networking
caching
concurrency
scalability
architecture
backend
frontend
database
databases
`
    .trim()
    .split("\n")
    .map((term) => term.trim())
    .filter(Boolean);

const HARD_CASE_SENSITIVE = new Set(["Go", "REST"]);

const SOFT_PATTERNS = [
    "collaborat(?:e|es|ed|ing|ion|ions|ive)",
    "partner(?:s|ed|ing|ship|ships)",
    "cross[\\s-]functional(?:ly)?",
    "teamwork",
    "team[\\s-]player",
    "leadership",
    "leading",
    "mentor(?:s|ed|ing|ship)?",
    "coach(?:es|ed|ing)?",
    "communicat(?:e|es|ed|ing|ion|ions)",
    "stakeholder(?:s)?",
    "problem[\\s-]solving",
    "critical[\\s-]thinking",
    "decision[\\s-]making",
    "conflict[\\s-]resolution",
    "time[\\s-]management",
    "adaptab(?:le|ility)",
    "empath(?:y|etic)",
    "creativ(?:e|ity)",
    "interpersonal",
    "relationship[\\s-]building",
    "knowledge[\\s-]sharing",
    "upskill(?:s|ed|ing)?",
    "onboard(?:s|ed|ing)?",
    "facilitat(?:e|es|ed|ing|ion)",
    "negoti(?:ate|ates|ated|ating|ation)",
    "public[\\s-]speaking",
    "presentation skills",
    "ownership",
    "proactive",
    "cross[\\s-]team",
].map((source) => new RegExp(wordBoundary(source), "gi"));

const METRIC_PATTERNS = [
    /(?<![\w.])[$€£¥]\s?\d+(?:,\d{3})*(?:\.\d+)?(?:\s?(?:k|m|b|bn|million|billion|trillion|thousand))?\+?(?![\w])/gi,
    /(?<![\w.])\d+(?:,\d{3})*(?:\.\d+)?\+?\s?(?:%|(?:percent|percentage|milliseconds?|ms|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?|million|billion|trillion|thousand|k|m|b|bn|x|times|gb|mb|tb|kb|ghz|mhz|kg|km)\b)/gi,
    /(?<![\w.])\d+(?:,\d{3})*(?:\.\d+)?\+?(?![\w.])/g,
    /(?<![A-Za-z0-9_])(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|dozen)(?=\s+(?:years?|months?|weeks?|days?|hours?|minutes?|seconds?|engineers?|people|employees?|users?|customers?|writers?|clients?|teams?|countries?|projects?|times?))/gi,
    new RegExp(wordBoundary("half"), "gi"),
];

const IGNORE_PATTERNS = [/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, /\b(?:https?:\/\/|www\.)[^\s]+/gi, /\b[\w-]+\.(?:com|org|net|io|dev|edu|co)\b/gi, /(?:\+?\d[\s().-]*){7,}\d/g];

const ACTION_VERBS = `
accelerate achieve add administer advise analyze architect audit author automate boost build champion collect complete
conceive conduct consolidate construct convert coordinate create cut debug decrease define deliver deploy design develop
diagnose direct discover double draft drive eliminate enable engineer enhance establish evaluate execute expand forecast
found generate grow guide head hire identify implement improve increase initiate innovate inspect install integrate
introduce invent investigate launch lead maintain manage map market migrate model modernize monitor optimize orchestrate
organize overhaul own pilot pioneer plan present prioritize produce program promote propose prototype provide publish
reduce redesign refactor reorganize replace research resolve restructure return review revamp rewrite run save scale
scope secure ship shorten simplify spearhead standardize strengthen supervise test track train transform
transition troubleshoot tune unify upgrade validate write
`
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const ACTION_IRREGULAR: Record<string, string[]> = {
    build: ["built", "builds", "building"],
    cut: ["cuts", "cutting"],
    drive: ["drove", "drives", "driving"],
    grow: ["grew", "grown", "grows", "growing"],
    lead: ["led", "leads", "leading"],
    rewrite: ["rewrote", "rewritten", "rewrites", "rewriting"],
    run: ["ran", "runs", "running"],
    write: ["wrote", "written", "writes", "writing"],
};

const ACTION_DOUBLE = new Set(["debug", "map", "plan", "program", "ship"]);
const ACTION_NO_THIRD = new Set(["test", "map", "plan", "model", "program", "review", "track", "train", "guide", "market", "head", "audit", "forecast", "build", "design", "rewrite", "engineer"]);

function actionForms(verb: string): string[] {
    const forms = ACTION_IRREGULAR[verb]
        ? [verb, ...ACTION_IRREGULAR[verb]]
        : verb.endsWith("e")
          ? [verb, `${verb}s`, `${verb}d`, `${verb.slice(0, -1)}ing`]
          : /[^aeiou]y$/.test(verb)
            ? [verb, `${verb.slice(0, -1)}ies`, `${verb.slice(0, -1)}ied`, `${verb}ing`]
            : ACTION_DOUBLE.has(verb)
              ? [verb, `${verb}s`, `${verb}${verb.slice(-1)}ed`, `${verb}${verb.slice(-1)}ing`]
              : [verb, `${verb}s`, `${verb}ed`, `${verb}ing`];
    const odd: string[] = [];
    if (verb === "present" || verb === "engineer") odd.push(verb);
    if (ACTION_NO_THIRD.has(verb)) odd.push(`${verb}s`);
    return forms.filter((form) => !odd.includes(form));
}

const ACTION_PATTERN = new RegExp(
    wordBoundary(
        [...new Set(ACTION_VERBS.flatMap(actionForms))]
            .sort((a, b) => b.length - a.length)
            .map(escapeRe)
            .join("|"),
    ),
    "gi",
);

const ACHIEVEMENT_PATTERNS = [
    /\b(?:resulting in|resulted in|leading to|led to|used by|enabled|enabling|delivered|delivering|achieved|achieving|drove|driving|fueled|fueling|grew|growing|increased|increasing|reduced|reducing|cut|cutting|saved|saving|shortened|shortening|eliminated|eliminating|doubled|doubling|tripled|tripling|boosted|boosting|raised|raising|lowered|lowering|expanded|expanding|accelerated|accelerating|simplified|simplifying|transformed|transforming|improved|improving|scaled|scaling|secured|securing|launched|launching|shipped|shipping)\b(?:[^,.;\n]|[,.;](?=\d))*/gi,
    /\bto\s+(?:scale|scaling|transform|transforming|ensure|ensuring|secure|securing|drive|driving|grow|growing|increase|increasing|reduce|reducing|cut|cutting|save|saving|improve|improving|deliver|delivering|achieve|achieving|launch|launching|ship|shipping|build|building|create|creating|develop|developing|expand|expanding|accelerate|accelerating|simplify|simplifying|modernize|modernizing|support|supporting|enable|enabling)\b(?:[^,.;\n]|[,.;](?=\d))*/gi,
];

function escapeRe(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordBoundary(source: string): string {
    return `(?<![A-Za-z0-9_])(?:${source})(?![A-Za-z0-9_])`;
}

function termRegExp(term: string, caseSensitive = false): RegExp {
    const body = term
        .split(/[\s-]+/)
        .filter(Boolean)
        .map(escapeRe)
        .join("[\\s-]+");
    return new RegExp(wordBoundary(body), caseSensitive ? "g" : "gi");
}

const HARD_PATTERNS = HARD_TERMS.map((term) => termRegExp(term, HARD_CASE_SENSITIVE.has(term)));

function trimRange(text: string, start: number, end: number): [number, number] {
    let from = start;
    let to = end;
    while (from < to && /\s/.test(text[from])) from += 1;
    while (to > from && /\s/.test(text[to - 1])) to -= 1;
    return [from, to];
}

export function classify(text: string): HighlightSpan[] {
    if (!text) return [];
    const ignored = new Uint8Array(text.length);
    for (const pattern of IGNORE_PATTERNS) {
        pattern.lastIndex = 0;
        for (const match of text.matchAll(pattern)) {
            const start = match.index ?? 0;
            for (let index = start; index < start + match[0].length; index += 1) ignored[index] = 1;
        }
    }
    const candidates: HighlightSpan[] = [];
    const collect = (kind: HighlightKind, pattern: RegExp) => {
        pattern.lastIndex = 0;
        for (const match of text.matchAll(pattern)) {
            const start = match.index ?? 0;
            const end = start + match[0].length;
            if (end <= start) continue;
            let blocked = false;
            for (let index = start; index < end; index += 1) {
                if (ignored[index]) {
                    blocked = true;
                    break;
                }
            }
            if (!blocked) candidates.push({ kind, start, end });
        }
    };
    for (const pattern of HARD_PATTERNS) collect("hard", pattern);
    for (const pattern of SOFT_PATTERNS) collect("soft", pattern);
    for (const pattern of METRIC_PATTERNS) collect("metric", pattern);
    collect("action", ACTION_PATTERN);
    candidates.sort((a, b) => PRIORITY[b.kind] - PRIORITY[a.kind] || b.end - b.start - (a.end - a.start) || a.start - b.start);

    const taken = new Uint8Array(text.length);
    const spans: HighlightSpan[] = [];
    for (const candidate of candidates) {
        let free = true;
        for (let index = candidate.start; index < candidate.end; index += 1) {
            if (taken[index]) {
                free = false;
                break;
            }
        }
        if (!free) continue;
        for (let index = candidate.start; index < candidate.end; index += 1) taken[index] = 1;
        const [start, end] = trimRange(text, candidate.start, candidate.end);
        if (end > start) spans.push({ kind: candidate.kind, start, end });
    }

    const achievements: HighlightSpan[] = [];
    for (const pattern of ACHIEVEMENT_PATTERNS) {
        pattern.lastIndex = 0;
        for (const match of text.matchAll(pattern)) {
            const start = match.index ?? 0;
            achievements.push({ kind: "achievement", start, end: start + match[0].length });
        }
    }
    achievements.sort((a, b) => a.start - b.start);
    for (const clause of achievements) {
        let segment = -1;
        const flush = (end: number) => {
            if (segment < 0) return;
            const [start, stop] = trimRange(text, segment, end);
            segment = -1;
            if (stop <= start) return;
            if (!/[A-Za-z0-9]/.test(text.slice(start, stop)) || stop - start < 4) return;
            for (let index = start; index < stop; index += 1) taken[index] = 1;
            spans.push({ kind: "achievement", start, end: stop });
        };
        for (let index = clause.start; index < clause.end; index += 1) {
            if (!taken[index] && !ignored[index]) {
                if (segment < 0) segment = index;
            } else {
                flush(index);
            }
        }
        flush(clause.end);
    }
    spans.sort((a, b) => a.start - b.start);
    return spans;
}

let measure: CanvasRenderingContext2D | null = null;

function measureContext(): CanvasRenderingContext2D {
    if (measure) return measure;
    const context = document.createElement("canvas").getContext("2d");
    if (!context) throw new Error("2d canvas unavailable. Reload the page.");
    measure = context;
    return context;
}

function multiply(first: number[], second: number[]): number[] {
    return [first[0] * second[0] + first[2] * second[1], first[1] * second[0] + first[3] * second[1], first[0] * second[2] + first[2] * second[3], first[1] * second[2] + first[3] * second[3], first[0] * second[4] + first[2] * second[5] + first[4], first[1] * second[4] + first[3] * second[5] + first[5]];
}

interface Piece {
    text: string;
    left: number;
    baseline: number;
    width: number;
    fontHeight: number;
    fontFamily: string;
    start: number;
    end: number;
}

export function highlightRects(items: PdfTextItem[], styles: Record<string, PdfTextStyle>, viewport: number[], pageWidth: number, pageHeight: number): HighlightRect[] {
    const pieces: Piece[] = [];
    let stream = "";
    for (const item of items) {
        const text = typeof item?.str === "string" ? item.str : "";
        if (!text?.trim() || !Array.isArray(item.transform) || !(item.width > 0)) continue;
        const tx = multiply(viewport, item.transform);
        if (Math.abs(Math.atan2(tx[1], tx[0])) > 0.01) continue;
        const fontHeight = Math.hypot(tx[2], tx[3]);
        if (!(fontHeight > 0)) continue;
        const family = styles[item.fontName ?? ""]?.fontFamily || "sans-serif";
        const left = tx[4];
        const baseline = tx[5];
        const previous = pieces[pieces.length - 1];
        if (previous) {
            const sameLine = Math.abs(baseline - previous.baseline) < Math.max(fontHeight, previous.fontHeight) * 0.5;
            if (!sameLine) stream += "\n";
            else if (!/\s$/.test(previous.text) && !/^\s/.test(text) && left - (previous.left + previous.width) > fontHeight * 0.15) stream += " ";
        }
        const start = stream.length;
        stream += text;
        pieces.push({ text, left, baseline, width: item.width, fontHeight, fontFamily: family, start, end: stream.length });
    }
    const spans = classify(stream);
    if (spans.length === 0) return [];
    const context = measureContext();
    let font = "";
    const rects: HighlightRect[] = [];
    for (const span of spans) {
        for (const piece of pieces) {
            if (piece.end <= span.start || piece.start >= span.end) continue;
            const [from, to] = trimRange(piece.text, Math.max(span.start, piece.start) - piece.start, Math.min(span.end, piece.end) - piece.start);
            if (to <= from) continue;
            const next = `${piece.fontHeight}px ${piece.fontFamily}`;
            if (font !== next) {
                context.font = next;
                font = next;
            }
            const total = context.measureText(piece.text).width;
            if (!(total > 0)) continue;
            const scale = piece.width / total;
            const before = context.measureText(piece.text.slice(0, from)).width;
            const through = context.measureText(piece.text.slice(0, to)).width;
            const width = (through - before) * scale;
            if (!(width > 0)) continue;
            const pad = piece.fontHeight * 0.12;
            rects.push({
                kind: span.kind,
                left: (piece.left + before * scale - pad) / pageWidth,
                top: (piece.baseline - piece.fontHeight * 0.86) / pageHeight,
                width: (width + pad * 2) / pageWidth,
                height: (piece.fontHeight * 1.1) / pageHeight,
            });
        }
    }
    return rects;
}

if (import.meta.env.DEV) {
    const sample = "Built data pipelines, collaborating cross-functionally to cut latency by 42 percent.";
    const spans = classify(sample);
    const kinds = new Set(spans.map((span) => span.kind));
    const clean = spans.every((span, index) => index === 0 || spans[index - 1].end <= span.start);
    const covered = ["action", "hard", "soft", "metric", "achievement"].every((kind) => kinds.has(kind as HighlightKind));
    const quiet = classify("jordan.rivera@example.com").length === 0;
    if (!clean || !covered || !quiet) console.error("highlight: self-check failed");
}
