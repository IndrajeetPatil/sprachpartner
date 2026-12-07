// Audits every pinned model download against Hugging Face and GitHub: the
// pinned commit must exist, the repository must be public and ungated, and no
// file at that commit may carry a security finding from Hugging Face's
// scanners (ClamAV, Protect AI, JFrog, VirusTotal, pickle imports). Licence,
// downloads, likes, and whether a newer commit exists are reported for review.
//
// Usage: node scripts/checkModels.ts  (exit code 1 when any check fails)
import {
  ASR_OPTIONS,
  LLM_REVISIONS,
  MODEL_LIB_REVISION,
  VOICE_OPTION,
} from "../src/lib/models.ts";

const HUB = "https://huggingface.co/api/models";
const LIB_REPOSITORY = "mlc-ai/binary-mlc-llm-libs";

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

interface ModelInfo {
  sha: string;
  downloads?: number;
  likes?: number;
  gated?: boolean | string;
  disabled?: boolean;
  private?: boolean;
  cardData?: { license?: string };
}

interface TreeEntry {
  type: "file" | "directory";
  path: string;
  /** Overall `status` plus one `{ status }` entry per scanner. */
  securityFileStatus?: Record<string, unknown>;
}

/**
 * Each scanner's verdict on one file.
 * @param entry - Tree entry with security status expanded.
 * @returns Scanner name and status pairs; empty when never scanned.
 */
function verdicts(entry: TreeEntry): [string, string][] {
  return Object.entries(entry.securityFileStatus ?? {}).flatMap(
    ([scanner, result]) => {
      const status =
        typeof result === "object" && result !== null && "status" in result
          ? result.status
          : undefined;
      return typeof status === "string" ? [[scanner, status]] : [];
    },
  );
}

/**
 * Fetches JSON, following the Hub's `Link: <…>; rel="next"` pagination.
 * @param url - First page.
 * @returns Every page, concatenated when the pages are arrays.
 */
async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { "User-Agent": "sprachpartner-model-audit" },
  });
  if (!response.ok) {
    throw new Error(`${response.status} for ${url}`);
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const body = (await response.json()) as T;
  const next = /<([^>]+)>;\s*rel="next"/u.exec(
    response.headers.get("link") ?? "",
  )?.[1];
  if (next !== undefined && Array.isArray(body)) {
    const rest = await getJson<T>(next);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return [...body, ...(rest as unknown[])] as T;
  }
  return body;
}

/**
 * Audits one Hugging Face pin.
 * @param target - Repository, commit, and optional folder.
 * @returns A summary line, and problems found (none means the pin passes).
 */
async function auditHub(
  target: Target,
): Promise<{ summary: string; problems: string[] }> {
  const { repo, revision, path = "" } = target;
  const problems: string[] = [];
  const [pinned, head, tree] = await Promise.all([
    getJson<ModelInfo>(`${HUB}/${repo}/revision/${revision}`),
    getJson<ModelInfo>(`${HUB}/${repo}`),
    getJson<TreeEntry[]>(
      `${HUB}/${repo}/tree/${revision}/${path}?recursive=true&expand=true`,
    ),
  ]);
  if (pinned.sha !== revision) {
    problems.push(`commit ${revision} not found`);
  }
  if (head.private === true || head.disabled === true) {
    problems.push("repository is private or disabled");
  }
  if (head.gated !== undefined && head.gated !== false) {
    problems.push(`repository is gated (${String(head.gated)})`);
  }

  const files = tree.filter((entry) => entry.type === "file");
  let partial = 0;
  for (const file of files) {
    const results = verdicts(file);
    const findings = results.filter(
      ([, status]) => status !== CLEAN && !INCOMPLETE.has(status),
    );
    for (const [scanner, status] of findings) {
      problems.push(`${file.path}: ${scanner} reports "${status}"`);
    }
    if (!results.some(([, status]) => status === CLEAN)) {
      partial += 1;
    }
  }

  const licence = pinned.cardData?.license ?? "none declared";
  const newer = head.sha === revision ? "" : `; newer commit ${head.sha}`;
  const summary =
    `${repo}@${revision.slice(0, 7)}${path ? ` (${path})` : ""}: ` +
    `${files.length} files, ${partial} with no clean scan yet; licence ${licence}; ` +
    `${head.downloads ?? 0} downloads last month, ${head.likes ?? 0} likes${newer}`;
  return { summary, problems };
}

/**
 * Audits the pinned commit of the compiled WebLLM libraries on GitHub.
 * @returns Problems found.
 */
async function auditLibraries(): Promise<string[]> {
  const base = `https://api.github.com/repos/${LIB_REPOSITORY}/commits`;
  const pinned = await getJson<{ sha: string }>(
    `${base}/${MODEL_LIB_REVISION}`,
  );
  const head = await getJson<{ sha: string }>(`${base}/main`);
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
