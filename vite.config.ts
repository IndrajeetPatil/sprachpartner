import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

// Vite+ configures the dev and build servers, the formatter (Oxfmt), the
// linter (Oxlint), the unit tests (Vitest) and the task runner.

// Keep the `fmt` and `lint` blocks as plain literals, without variables, spreads,
// or function calls: `vp check`, `vp fmt`, and `vp lint` then read them without
// running this file. Both tools already skip everything in .gitignore (build
// output, coverage, and reports), so neither block repeats those paths.

const isCI = Boolean(process.env["CI"]);

export default defineConfig({
  // GitHub Pages serves the site from /<repository>/; local runs use the root.
  base: process.env["PAGES_BASE"] ?? "/",
  server: { port: 5188, strictPort: true, host: "127.0.0.1" },
  preview: { port: 5189, strictPort: true, host: "127.0.0.1" },
  // The model runtimes are large by nature and load only when a chat starts.
  build: { target: "es2024", chunkSizeWarningLimit: 7000 },
  // The model runtimes run in module workers and load their own WASM.
  worker: { format: "es" },
  optimizeDeps: { exclude: ["@huggingface/transformers", "@mlc-ai/web-llm"] },
  run: {
    cache: false,
    tasks: {
      check: "vp check --deny-warnings --continue-on-error",
      "test:unit": "vp test --run --coverage",
      fallow: {
        command:
          "fallow doctor --quiet && fallow --fail-on-findings && fallow security && fallow health --fail-on-findings --fail-on-stale-threshold-override=stale --min-score 90",
        dependsOn: ["test:unit"],
      },
      lighthouse:
        "PAGES_BASE=/sprachpartner/ vp build --logLevel warn && vp dlx --silent @lhci/cli@0.18.0 collect && vp dlx --silent @lhci/cli@0.18.0 assert",
      "test:e2e": "playwright test",
      build: "vp build --logLevel warn",
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    reporters: isCI ? ["dot", "github-actions"] : ["default"],
    // `vitest doctor` recommends worker threads for this suite. Isolation stays
    // on, so module state still cannot leak between files.
    pool: "threads",
    restoreMocks: true,
    unstubGlobals: true,
    sequence: { shuffle: true },
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage",
      reporter: ["text", "html", "json"],
      // Pure logic only; the workers, IndexedDB, audio and hooks run in the
      // browser and are exercised by the end-to-end suite.
      include: [
        "src/lib/asrProtocol.ts",
        "src/lib/diff.ts",
        "src/lib/llmConfig.ts",
        "src/lib/modelAuditSchemas.ts",
        "src/lib/prompts.ts",
        "src/lib/resample.ts",
        "src/lib/schemas.ts",
        "src/lib/sentences.ts",
        "src/lib/theme.ts",
        "src/lib/transcript.ts",
        "src/lib/ttsProtocol.ts",
        "src/lib/workerClient.ts",
      ],
      thresholds: {
        statements: 100,
        // Most uncovered branches are `?? 0` guards for unchecked index access.
        branches: 80,
        functions: 100,
        lines: 100,
      },
    },
  },
  fmt: {
    printWidth: 80,
    trailingComma: "all",
    objectWrap: "preserve",
    singleAttributePerLine: true,
    sortImports: {},
    ignorePatterns: [
      "**/*.md",
      // Tombi formats TOML (tombi.toml) and keeps arrays one item per line;
      // Oxfmt would collapse short ones.
      "**/*.toml",
      "pnpm-lock.yaml",
      "skills-lock.json",
    ],
  },
  lint: {
    plugins: [
      "eslint",
      "typescript",
      "unicorn",
      "oxc",
      "import",
      "promise",
      "vitest",
      "react",
      "react-perf",
      "jsx-a11y",
    ],
    categories: {
      correctness: "error",
      suspicious: "error",
      perf: "error",
    },
    env: { browser: true, node: true, builtin: true },
    options: {
      typeAware: true,
      typeCheck: true,
      reportUnusedDisableDirectives: "error",
    },
    overrides: [
      {
        // Worker and worklet ports post to their page and take no target origin.
        files: ["**/*Worker.ts", "public/*-worklet.js"],
        rules: { "unicorn/require-post-message-target-origin": "off" },
      },
    ],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      // Security: no DOM sinks that parse strings as HTML.
      "no-restricted-properties": [
        "error",
        { property: "innerHTML" },
        { property: "outerHTML" },
        { property: "insertAdjacentHTML" },
        { property: "createContextualFragment" },
        { property: "setHTMLUnsafe" },
        { object: "document", property: "write" },
        { object: "document", property: "writeln" },
      ],
      "no-eval": "error",
      "no-new-func": "error",
      "typescript/no-implied-eval": "error",
      "import/no-dynamic-require": ["error", { esmodule: true }],
      "typescript/no-floating-promises": "error",
      "typescript/no-misused-promises": "error",
      "react/rules-of-hooks": "error",
      "react/exhaustive-deps": "error",
      "import/no-unassigned-import": ["error", { allow: ["**/*.css"] }],
      // The automatic JSX runtime needs no React import.
      "react/react-in-jsx-scope": "off",
      // React state is copy-on-write; mapping with spreads is how it updates.
      "oxc/no-map-spread": "off",
      // Promise chains here end in state setters, not return values.
      "promise/always-return": "off",
      "react-perf/jsx-no-new-function-as-prop": "off",
      "react-perf/jsx-no-new-object-as-prop": "off",
      "react-perf/jsx-no-new-array-as-prop": "off",
    },
  },
  // The React Compiler memoises components and hooks at build time, so the
  // code has no manual useCallback or useMemo. The build fails on any
  // component or hook it cannot compile.
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset({ panicThreshold: "all_errors" })] }),
    tailwindcss(),
  ],
});
