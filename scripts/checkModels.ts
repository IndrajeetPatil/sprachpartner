// Audits every pinned model download against Hugging Face and GitHub: the
// pinned commit must exist, the repository must be public and ungated, and no
// file at that commit may carry a security finding from Hugging Face's
// scanners (ClamAV, Protect AI, JFrog, VirusTotal, pickle imports). Licence,
// downloads, likes, and whether a newer commit exists are reported for review.
//
// Usage: node scripts/checkModels.ts  (exit code 1 when any check fails)
import { z } from "zod";

import {
  commitInfoSchema,
  modelInfoSchema,
  scannerStatusSchema,
  treeEntrySchema,
} from "../src/lib/modelAuditSchemas.ts";
import type { ModelInfo, TreeEntry } from "../src/lib/modelAuditSchemas.ts";
import {
  ASR_OPTIONS,
  LLM_REVISIONS,
  MODEL_LIB_REVISION,
  VOICE_OPTION,
} from "../src/lib/models.ts";

const HUB = "https://huggingface.co/api/models";
const LIB_REPOSITORY = "mlc-ai/binary-mlc-llm-libs";
const ALLOWED_ORIGINS = new Set([
  "https://huggingface.co",
  "https://api.github.com",
]);

/**
 * Scanner results that are not findings: clean, not run yet, or failed to
 * run. The pickle scanner reports "error" on MLC's raw tensor shards, which
 * are not pickles, so a scanner error only marks the file as partly scanned.
 */
const CLEAN = "safe";
const INCOMPLETE = new Set(["unscanned", "queued", "error"]);

interface Target {
  repo: string;
  revision: string;
  /** Only audit files under this folder of the repository. */
  path?: string;
}

/**
 * One scanner's status string.
 * @param result - The scanner's entry.
 * @returns The status, or undefined when missing.
 */
function scannerStatus(result: unknown): string | undefined {
  const parsed = scannerStatusSchema.safeParse(result);
  return parsed.success ? parsed.data.status : undefined;
}

/**
 * Each scanner's verdict on one file.
 * @param entry - Tree entry with security status expanded.
 * @returns Scanner name and status pairs; empty when never scanned.
 */
function verdicts(entry: TreeEntry): [string, string][] {
  return Object.entries(entry.securityFileStatus ?? {}).flatMap(
    ([scanner, result]): [string, string][] => {
      const status = scannerStatus(result);
      return status === undefined ? [] : [[scanner, status]];
    },
  );
}

/**
 * The next page from a `Link: <…>; rel="next"` header.
 * @param response - A Hub response.
 * @returns The next page URL, if any.
 */
function nextPage(response: Response): string | undefined {
  return /<([^>]+)>;\s*rel="next"/u.exec(
    response.headers.get("link") ?? "",
  )?.[1];
}

/**
 * Parses and validates that a URL belongs to an allowlisted API origin.
 * @param url - Candidate URL.
 * @returns Normalised URL string.
 */
function parseAllowedUrl(url: string): string {
  const parsed = new URL(url);
  if (!ALLOWED_ORIGINS.has(parsed.origin)) {
    throw new Error(`Disallowed origin: ${parsed.origin}`);
  }
  return parsed.href;
}

/**
 * Fetches from an allowlisted API origin and fails on non-OK status.
 * @param url - Candidate URL.
 * @returns The OK response.
 */
async function fetchAllowed(url: string): Promise<Response> {
  const response = await fetch(parseAllowedUrl(url), {
    headers: { "User-Agent": "sprachpartner-model-audit" },
  });
  if (!response.ok) {
    throw new Error(`${response.status} for ${url}`);
  }
  return response;
}

/**
 * Fetches and validates JSON from an allowlisted API origin.
 * @param url - Target URL.
 * @param schema - Zod schema for the response body.
 * @returns Validated response body.
 */
async function getJson<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetchAllowed(url);
  return schema.parse(await response.json());
}

/**
 * Fetches and validates a paginated JSON array from an allowlisted API origin.
 * @param url - First page.
 * @param itemSchema - Zod schema for each array item.
 * @returns Every page concatenated.
 */
async function getJsonArray<T>(
  url: string,
  itemSchema: z.ZodType<T>,
): Promise<readonly T[]> {
  const response = await fetchAllowed(url);
  const page = z
    .array(itemSchema)
    .readonly()
    .parse(await response.json());
  const next = nextPage(response);
  if (next === undefined) {
    return page;
  }
  return [...page, ...(await getJsonArray(next, itemSchema))];
}

/**
 * Whether the repository can no longer be downloaded anonymously.
 * @param head - The repository's current info.
 * @returns True when private or disabled.
 */
function isUnavailable(head: ModelInfo): boolean {
  return head.private === true || head.disabled === true;
}

/**
 * Whether the repository requires accepting terms before download.
 * @param head - The repository's current info.
 * @returns True when gated.
 */
function isGated(head: ModelInfo): boolean {
  return head.gated !== undefined && head.gated !== false;
}

/**
 * Problems with the repository and its pinned commit.
 * @param target - The pin.
 * @param pinned - Info at the pinned commit.
 * @param head - Current info.
 * @returns Problems found.
 */
function repoProblems(
  target: Target,
  pinned: ModelInfo,
  head: ModelInfo,
): string[] {
  return [
    pinned.sha === target.revision
      ? null
      : `commit ${target.revision} not found`,
    isUnavailable(head) ? "repository is private or disabled" : null,
    isGated(head) ? `repository is gated (${String(head.gated)})` : null,
  ].filter((problem) => problem !== null);
}

/**
 * Scanner findings on one file.
 * @param file - Tree entry with security status expanded.
 * @returns One problem per scanner that flagged the file.
 */
function fileProblems(file: TreeEntry): string[] {
  return verdicts(file)
    .filter(([, status]) => status !== CLEAN && !INCOMPLETE.has(status))
    .map(([scanner, status]) => `${file.path}: ${scanner} reports "${status}"`);
}

/**
 * Whether any scanner has cleared the file.
 * @param file - Tree entry with security status expanded.
 * @returns True when at least one scan is clean.
 */
function hasCleanScan(file: TreeEntry): boolean {
  return verdicts(file).some(([, status]) => status === CLEAN);
}

/**
 * The pin as `repo@commit (folder)`.
 * @param target - The pin.
 * @returns The label.
 */
function pinLabel(target: Target): string {
  const { path = "" } = target;
  const folder = path === "" ? "" : ` (${path})`;
  return `${target.repo}@${target.revision.slice(0, 7)}${folder}`;
}

/**
 * The licence the model card declares.
 * @param pinned - Info at the pinned commit.
 * @returns The licence, or "none declared".
 */
function licenceOf(pinned: ModelInfo): string {
  return pinned.cardData?.license ?? "none declared";
}

/**
 * Licence and popularity of the repository.
 * @param pinned - Info at the pinned commit.
 * @param head - Current info.
 * @returns The summary tail.
 */
function standing(pinned: ModelInfo, head: ModelInfo): string {
  return `licence ${licenceOf(pinned)}; ${head.downloads ?? 0} downloads last month, ${head.likes ?? 0} likes`;
}

/**
 * Audits one Hugging Face pin.
 * @param target - Repository, commit, and optional folder.
 * @returns A summary line, and problems found (none means the pin passes).
 */
async function auditHub(
  target: Target,
): Promise<{ summary: string; problems: string[] }> {
  const { repo, revision } = target;
  const [pinned, head, tree] = await Promise.all([
    getJson(`${HUB}/${repo}/revision/${revision}`, modelInfoSchema),
    getJson(`${HUB}/${repo}`, modelInfoSchema),
    getJsonArray(
      `${HUB}/${repo}/tree/${revision}/${target.path ?? ""}?recursive=true&expand=true`,
      treeEntrySchema,
    ),
  ]);
  const files = tree.filter((entry) => entry.type === "file");
  const partial = files.filter((file) => !hasCleanScan(file)).length;
  const newer = head.sha === revision ? "" : `; newer commit ${head.sha}`;
  return {
    summary:
      `${pinLabel(target)}: ${files.length} files, ${partial} with no clean scan yet; ` +
      `${standing(pinned, head)}${newer}`,
    problems: [
      ...repoProblems(target, pinned, head),
      ...files.flatMap(fileProblems),
    ],
  };
}

/**
 * Audits the pinned commit of the compiled WebLLM libraries on GitHub.
 * @returns Problems found.
 */
async function auditLibraries(): Promise<string[]> {
  const base = `https://api.github.com/repos/${LIB_REPOSITORY}/commits`;
  const pinned = await getJson(
    `${base}/${MODEL_LIB_REVISION}`,
    commitInfoSchema,
  );
  const head = await getJson(`${base}/main`, commitInfoSchema);
  const newer = head.sha === pinned.sha ? "" : `; newer commit ${head.sha}`;
  console.log(
    `${LIB_REPOSITORY}@${MODEL_LIB_REVISION.slice(0, 7)} (GitHub)${newer}`,
  );
  return pinned.sha === MODEL_LIB_REVISION
    ? []
    : [`commit ${MODEL_LIB_REVISION} not found`];
}

const targets: Target[] = [
  ...Object.entries(LLM_REVISIONS).map(([id, revision]) => ({
    repo: `mlc-ai/${id}`,
    revision,
  })),
  ...ASR_OPTIONS.map(({ id, revision }) => ({ repo: id, revision })),
  {
    repo: VOICE_OPTION.repo,
    revision: VOICE_OPTION.revision,
    path: VOICE_OPTION.path,
  },
];

const failures: string[] = [];
const results = await Promise.allSettled(targets.map(auditHub));
for (const [index, result] of results.entries()) {
  const repo = targets[index]?.repo ?? "";
  if (result.status === "fulfilled") {
    console.log(result.value.summary);
    failures.push(
      ...result.value.problems.map((problem) => `${repo}: ${problem}`),
    );
  } else {
    failures.push(`${repo}: ${String(result.reason)}`);
  }
}
try {
  failures.push(...(await auditLibraries()));
} catch (error) {
  failures.push(`${LIB_REPOSITORY}: ${String(error)}`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} problem(s):`);
  for (const failure of failures) {
    console.error(`  ✗ ${failure}`);
  }
  process.exitCode = 1;
} else {
  console.log("\nEvery pinned model passes.");
}
