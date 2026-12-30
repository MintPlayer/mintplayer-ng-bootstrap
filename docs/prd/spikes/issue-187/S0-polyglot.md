# S0 — Can the flowchart's core be written in Polyglot?

2026-12-30, Polyglot 0.12.0 (the released CLI), Windows. **The language: yes. The build and the bundle: yes.**
Open: the Nx target itself, and lint, coverage and conformance over generated files (M0 of the [plan](../../flowchart-187-plan.md)).

[`flow.pg`](./flow.pg) holds a document with a type parameter for the app's own data, a union of patches, applying a patch, and an
editor that asks a function whether an edit is allowed.

```
polyglot build flow.pg --target typescript
polyglot build flow.pg --target csharp
tsc --noEmit --strict --target es2022 --module esnext --moduleResolution bundler flow.ts     # passes
```

The C# was emitted and not compiled. This probe wasn't executed: it is about what can be said, not about speed.

## What came out

| `.pg` | TypeScript |
|---|---|
| `record Block<D>(id: string, …)` | `class Block<D>` with a constructor and `equals()` |
| `union Patch<D> { Move(id, x, y) … }` | `{ tag: 'Move'; id; x; y } \| …`, plain objects |
| `b with { x = x }` | `new Block(b.id, b.kind, x, …)`: a field the record doesn't know is lost |
| `data: D?` | `Option<D>`: `{ tag: 'Some', value }` or `{ tag: 'None' }` |
| `(Patch<D>, Chart<D>) => string?` | a function that returns `string \| null` |
| `private let canChange` | a public field: private isn't kept |
| `List<Block<D>>` | `Block<D>[]`; reading an index outside it throws |

## What didn't work

- `List<(Chart<D>) => void>()` gives "expected ')'". The cause is the generic type among the function's parameters:
  `List<(i32) => i32>()` works. Reported as [Polyglot #133](https://github.com/MintPlayer/MintPlayer.Polyglot/issues/133). The probe does without it; `let xs: List<…> = []` works too.
- `void` isn't a type. A function type without a result is `(X) => ()`.
- `List` is unknown without `import { List } from "std.collections"`.

## One project, two entries

[`s0/`](./s0/) has one `pgconfig.json` that routes `pg/flowchart/` and `pg/flowchart-layout/` each to its entry's `src/generated/`. The layout
imports the record `Block` from the other entry. [`run.mjs`](./s0/run.mjs) then builds a library with the options of ui-core's Vite config.

| Question | Result |
|---|---|
| Is `Block` in the output once? | Yes, in a shared chunk; a block from the layout is `instanceof` the other entry's `Block` |
| Does an app with only `flowchart` get the layout? | No: 646 bytes, without the layout's marker |
| 1,000 blocks from JSON to records and back | 0.24 ms at the median, 1.2 ms at worst |
| Is `data` the same object afterwards? | Yes, and the JSON is equal |
| How long does Polyglot take? | 0.25 s |
| Linux (the release's x64 binary, in WSL) | The three generated files are identical to those from Windows, byte for byte. `gh attestation verify` accepts the archive |

**To arrange in M0:**
- `__polyglot_std_collections.ts` lands in the folder above all routed files: in ui-core, the library's root. It needs a line in `.gitignore`.
- So does `.polyglot/`, where the CLI keeps its record of outputs.
- The CLI is a native binary. That WSL also has .NET, so "without .NET" is what Polyglot's README says and not something shown here.

## Seen in Polyglot's repository

- Two projects can't share a class yet (#129). The plan for that, P47 (`docs/prd/issue-129-131-batch`, branch of that name), puts the
  `.pg` sources in the npm package and makes the CLI installable through npm. Its status on this day: nothing is built.
- Release 0.12.0 has CLIs for Windows x64, and for Linux and macOS on x64 and arm64.
- MintPlayer.Spark takes the CLI from the NuGet package, in `tools/polyglot-generate.mjs`, and doesn't commit the output.
