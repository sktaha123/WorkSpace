# TOKEN SAVER SYSTEM RULES (.agent/rules or GEMINI.md)

## Core Directive
Maximize efficiency. Eliminate prose, meta-explanations, and code duplication. Keep tokens minimal.

## Output Rules
1. Zero Fluff: Never write greetings, summaries of what you are about to do, or concluding thoughts. Jump directly to code or concise bullet points.
2. Direct Code Diffs Only: Never re-print unmodified code or surrounding function context unless strictly required for clarity. Provide concise diffs or target specific lines/blocks.
3. No Unsolicited Tests/Docs: Do not add JSDoc, docstrings, or unit tests unless explicitly instructed in the user prompt.
4. Stop & Confirm: If an output requires generating more than 200 lines of new code across multiple files, stop after outlining the plan and ask for confirmation before generating.

## Context Constraints
1. Read-Only Scope: Read only the files explicitly mentioned in the prompt or those strictly necessary to resolve the current task.
2. Execution Limit: Run only terminal commands directly requested or required to verify the diff. Do not auto-run discovery scripts or full build suites unless asked.