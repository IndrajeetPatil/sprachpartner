# Documentation illustration prompts

Final prompts used for the documentation figures.

## How Sprachpartner works

```text
Use case: infographic diagram. Create an original documentation illustration for the Sprachpartner German conversation tutor. Landscape 3:2, target 2400 × 1600 pixels, minimum width 1800 pixels. Match a restrained editorial warm-paper reference: flat canvas #faf8f4, ink #201d18, muted ink #5d574c, hairlines #e3ded2, sparse teal #14584d for the two tutor branches, muted rust #9a3d2e only for the privacy denial. Large Fraunces-like serif title and heading; Hanken Grotesk-like sans labels. Flat outline icons in ink, thin directional arrows, generous whitespace, precise grid alignment. No shadows, gradients, texture, 3D, cards, coloured-edge boxes, emoji, ordinal numbers, decorative footers, or invented statistics.

Title exactly: “How Sprachpartner works”.

Draw one large thin hairline boundary labelled exactly “Your device”. Everything except Hugging Face is inside this boundary. In its upper half, lay out the main flow left to right with clear arrowheads:
“Microphone” → “Audio worklet (16 kHz)” → “Whisper speech recognition” → “Transcript” → “Tutor model (WebGPU)”.
From “Tutor model (WebGPU)”, make two clean teal branches with no crossing arrows:
upper branch “Reply first” → “Piper voice (Thorsten)” → “Speaker”;
lower branch “Check in background” → “Word diff” → “Inline corrections”.
Inside the same device boundary, place a storage row below the flows, with only these two exact labels: “IndexedDB: conversations, vocabulary, settings” and “Cache Storage + OPFS: model files”.
Outside the device boundary at far right, place “Hugging Face”, and draw a muted arrow FROM Hugging Face INTO “Cache Storage + OPFS: model files”, labelled exactly “One-time download, after you agree”. Route this arrow along an unobstructed lower corridor so it never crosses any other arrow or text.
On the edge of the device boundary, place a small rust note exactly: “No audio or text leaves the browser”.
Spell every label exactly as quoted here. Add no other text. Check that the boundary includes all internal components and storage, excludes Hugging Face, and that arrows have the stated directions.
```

## One conversation turn

```text
Use case: infographic diagram. Create an original documentation illustration for the Sprachpartner German conversation tutor. Landscape 3:2, target 2400 × 1600 pixels, minimum width 1800 pixels. Restrained editorial warm-paper house style: perfectly flat canvas #faf8f4, ink #201d18, muted ink #5d574c, fine hairlines #e3ded2, sparse teal accent #14584d only for the tutor reply path. Large Fraunces-like serif title and heading; Hanken Grotesk-like sans labels. Flat outline icons in ink, thin directional arrows, generous whitespace, precise grid alignment. No shadows, gradients, texture, 3D, cards, coloured-edge boxes, emoji, ordinal numbers, decorative footers, or invented statistics.

Title exactly: “One conversation turn”.

Below the title, draw a horizontal time progression from left to right with three clearly separated horizontal lanes, each with a large serif lane label on the left. The only lane labels are “You”, “GPU queue”, and “Voice worker”. Use fine hairline rules to separate lanes, not boxes.
“You” lane: “Speak or type” → “Live transcript” → “Send”. Use three simple flat ink outline icons if useful.
“GPU queue” lane: show “Tutor reply (streamed)” then “Correction check” sequentially, with a thin directional arrow from the first to the second. There must be no overlap, because the two tasks share one GPU queue. Put this exact note directly under the correction check: “Runs after the reply, so you never wait for it”.
“Voice worker” lane: show “Synthesise sentence by sentence” beginning below and horizontally overlapping the duration of “Tutor reply (streamed)” to make the concurrency clear; then a directional arrow to “Play”.
A thin teal path from “Send” into “Tutor reply (streamed)” and along its streamed output to the synthesising step. Keep the rest of the diagram ink and muted ink. Make all arrows thin and directional; arrows never cross each other or any label. Align time columns cleanly and leave wide margins.
Spell every label exactly as quoted here. Add no other text.
```

## The tech stack

```text
Create a precise editorial documentation infographic, landscape 3:2, at least 1800 pixels wide if possible. Flat solid warm-paper canvas #faf8f4, dark ink #201d18, muted ink #5d574c, hairlines #e3ded2. This must look like an elegant printed technology index. Fraunces-like large serif title and band headings; Hanken Grotesk-like sans names. Four horizontal bands separated by hairline rules, ample whitespace, exact typography. Use only a few small accurate brand marks (React cyan atom, Tailwind cyan waves, TypeScript blue square TS, Zod blue hexagonal Z, Vite purple/yellow lightning, Playwright green/red theatre masks, GitHub black octocat). For EVERY OTHER item, use a small NEUTRAL BLACK OUTLINE icon, not a speculative brand logo: WebLLM = chip outline; Transformers.js = chip outline, absolutely no face or emoji; Piper TTS = speaker outline; ONNX Runtime Web = chip outline; WebGPU = graphics chip outline; IndexedDB = database cylinder outline, NOT a browser logo; Cache Storage = stacked storage outline; Origin Private File System = file folder outline; pnpm = package outline; GitHub Actions = connected nodes outline. All icons small and secondary. No gradients, shadows, textures, 3D, cards, coloured-edge boxes, emoji, decorative footers, arrows, or extra text.

Title exactly “The tech stack”.
Band 1 heading “Interface”; four items: “React”, “Tailwind CSS”, “TypeScript”, “Zod”.
Band 2 heading “On-device AI”; five items, each with its own icon: “WebLLM (MLC)” with secondary line “Gemma 4 E2B”; “Transformers.js” with secondary line “Whisper”; “Piper TTS” with secondary line “Thorsten voice”; “ONNX Runtime Web”; “WebGPU”.
Band 3 heading “Browser storage”; three items: “IndexedDB”, “Cache Storage”, “Origin Private File System”.
Band 4 heading “Tooling and hosting”; five items: “Vite+ (Vite, Rolldown, Oxlint, Oxfmt, Vitest)”, “pnpm”, “Playwright”, “GitHub Actions”, “GitHub Pages”. Give the Vite+ item extra width and break it over two lines if needed, preserving exact punctuation. Use a small black GitHub octocat for GitHub Pages.
Spell every label exactly as listed, preserve capitalisation, and add no other words. Keep all labels fully legible and uncrowded.
```

## How corrections work

```text
Documentation illustration for Sprachpartner. Landscape 3:2, 1800px wide. Flat #faf8f4 canvas, #201d18 ink, #5d574c muted labels, #e3ded2 thin rules, #14584d teal corrections, #9a3d2e rust strike-through. Large Fraunces-like serif title, Hanken Grotesk-like sans body. Match restrained paper and ink editorial style. No shadows gradients textures 3D coloured borders cards logos or decorative footers.
Title "How corrections work".
Two spacious horizontal sections separated by a neutral hairline.
Upper heading "Small edits, whole messages".
Show original German sentence exactly "Meine Fahrrad ist neu. Ich fahre damit zur Arbeit."
Below use thin arrow to corrected display, where only "Meine" is struck through in rust, followed by "Mein" in teal, then unchanged text "Fahrrad ist neu. Ich fahre damit zur Arbeit."
Below show exact note "Only the article changes. The second sentence stays."
Lower heading "An unchecked message stays unchecked".
Show a simple outline document icon labelled "Unusable response or timeout", thin arrow to untouched text "Meine Fahrrad ist neu. Ich fahre damit zur Arbeit." and a simple underline action "Check again".
Final note "The tutor replies first. Corrections follow in the background."
Every quoted text exact, generous spacing, readable labels. No invented additional labels.
```

Generated with the built-in image tool. No external icons or logos.
