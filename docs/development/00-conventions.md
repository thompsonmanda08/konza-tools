# Conventions

## A tool's shape

```
src/tools/<id>/
├── <id>.tsx            the screen
└── <verb>-<thing>.ts   the work, as plain functions with no React
src/app/(tools)/<id>/page.tsx    renders the screen and its <ToolGuide>, nothing else
src/__tests__/tools/             tests for both
```

The same `<id>` is the folder, the URL and the registry entry.

## Add a tool

1. Add it to `src/tools/registry.ts` with status `planned` or `building`.
2. Write the work as plain functions, with tests.
3. Write the screen inside `<ToolPage id="...">`. Copy `image-compress`.
4. Write its search title, steps and questions in `src/tools/guides.ts`. Add the page.
5. Set its status to `ready` and update its row in [TOOLS.md](../TOOLS.md).

## Screens

How they look and read: [design system](../brand/design-system/README.md).

- One column at 360px. Make buttons at least 44px tall.
- Show a clear message when a file fails, and carry on with the others.
- Put download buttons inside `<PaymentGate>` and use `<DownloadButton>`. Add `showsResult` when the
  result can be read there without a download. Show the result's details outside it, so the user
  knows what they pay for. Show it only when there is a result. A free tool has `isFree` in
  `registry.ts`: the gate and the button read it from `<ToolPage>`.
- Load a heavy library with `import()` when the user starts the tool, not when the page opens.
- A tool that changes photos one by one uses `<ImageTool>`, as Image Resize does.
- Use what is in `src/components/` before adding a component. Colors are in `src/app/globals.css`.

## Code

- TypeScript strict. Files in kebab-case, components in PascalCase.
- Go formatted with `gofmt`. Return errors, do not panic.

## Tests

Vitest with Testing Library for the web app, the standard `testing` package for Go. Both must stay
at 85% coverage; CI checks it. The web gate leaves out the two placeholder tools and the five UI
parts only they use.

jsdom cannot decode or encode real images, so `image-compress` tests replace those browser calls.
Check each tool by hand on a phone.
