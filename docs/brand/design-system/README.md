# Konza design system

![The Konza Atlas: the logo, and three phone screens](../atlas-preview.png)

How Konza looks, moves and speaks. Read it before you add or change a screen.

The code is the source of truth. This book holds the rules the code cannot state. The Atlas is this
book as a web page, next to the real colors and components. Open `docs/brand/atlas/index.html` in a
browser to read it.

After you change a color, a component or this book, run `pnpm atlas` in `frontend/web` and commit
the files it writes to `docs/brand/atlas/`. Never edit those by hand.

## Idea

Konza fixes small digital jobs on a cheap phone. Every design choice serves three ideas:

- **Show the repair.** A picture of a tool shows what the tool does: a photo shrinks, two sheets
  join. The finished state is the resting state.
- **One job per screen.** One column, one main button, one result.
- **Say what is true.** Show real sizes and real results. Never show a fake number or a fake
  progress bar. The examples on the home page use made-up names, and the page calls them examples.

The look comes from one move: the finished job, large, on a flat field of color. Everything around
it stays calm: ink buttons, medium type, a lot of plain ground.

## Logo

A wrench across a gear: the tool, and the thing that works again. The gear is cyan, the wrench is
accent navy.

- The drawing lives in `src/components/layout/logo.tsx`. Use `<LogoMark>`, not a copy of it.
- On a colored ground, set `--mark-gap` to that ground and `--mark-wrench` to a color that shows on
  it.
- Keep clear space of a quarter of the mark on all sides. The smallest size is 16px.
- The name is "Konza", in Manrope Medium, to the right of the mark.
- The gear may turn. The wrench never does.
- Do not recolor the gear, add an outline or a shadow, or put the mark on a photo.

## Color

Ink (`gray-900`) is for what you press and what you have chosen. Navy (`accent`) is for the wrench,
icons, links, focus and drawings. Cyan is the bright brand color: the gear, small details and large
grounds. Coral, violet and aqua go with it on the examples of the home page. The four fields are
pale, flat grounds behind a finished job, a tool picture or the place to put files.

- Cyan never carries text or meaning on white, because it is too pale there: about 2:1. Use navy.
- Text on cyan, coral, violet or aqua is ink or navy, never white.
- Grays are cool and the ink is near black. Use ours, not Tailwind's.
- Fields are flat. No gradients.
- Color never carries a message alone. Say it in words too.
- Konza is light only for now. `providers.tsx` forces it.

Each color has a job and a list of grounds it may sit on, in `docs/brand/design-system/tokens.json`.
Text needs a contrast of 4.5:1 on each ground. Icons and control outlines need 3:1. The build stops
if a pair fails.

## Type

Manrope for headings and the name. The phone's own font for everything else, because it costs no
data. Manrope comes in one weight, Medium, cut down to basic Latin: 7 KB. Size makes a heading, not
weight. Large headings are set tighter than small ones; `globals.css` works it out from the size, so
do not add `tracking-*` to a heading.

| Use            | Classes                     | Phone | Wide |
| -------------- | --------------------------- | ----- | ---- |
| Home title     | `text-[2.5rem] lg:text-6xl` | 40px  | 60px |
| Home section   | `text-3xl lg:text-4xl`      | 30px  | 36px |
| Result heading | `text-2xl sm:text-3xl`      | 24px  | 30px |
| Tool name      | `text-xl sm:text-4xl`       | 20px  | 36px |
| Kind of tool   | `text-xl`                   | 20px  | 20px |
| Name in a row  | `text-lg`                   | 18px  | 18px |
| Body, buttons  | `text-base`                 | 16px  | 16px |
| Details        | `text-sm text-gray-600`     | 14px  | 14px |

- Anything the user types in is 16px or more. Smaller text makes an iPhone zoom in.
- Headings use sentence case. Tool names keep their capitals.
- Let long file names wrap with `wrap-anywhere`. Names from WhatsApp differ only near the end.
- A button stays one height. `<ShortName>` cuts a long name in the middle, so the end still shows.
- No text under 14px.

## Space and shape

- Design at 360px wide first, with 16px at each side.
- Anything that can be tapped is at least 44px high and 44px wide.
- Large panels and buttons use `rounded-4xl` (28px). Cards and rows use `rounded-2xl` (20px). Fields
  and tool pictures use `rounded-xl` (16px). Choices are `rounded-full`. These are our sizes, set in
  `globals.css`, not Tailwind's.
- Cards have a thin border and no shadow. Only something that floats may have a shadow.
- A control has a 2px `border-control` outline, so it shows in bright sun.
- A tool screen starts as one column, at most 672px wide. Once files are chosen it widens to 1152px
  (`<ToolPage isWide>`). The home page is at most 1152px wide.

## Motion

Motion shows what happened. It is CSS only, so it costs almost no data.

| Name             | What it does                                | Time  |
| ---------------- | ------------------------------------------- | ----- |
| `animate-rise`   | New things come up into place               | 420ms |
| `animate-shrink` | The size bar goes from full to what is left | 900ms |
| `animate-turn`   | The gear turns while a tool works           | Loops |
| `.fix`           | A tool picture plays its repair             | 900ms |

- New things ease out with `ease-out-strong`.
- `animate-turn` is the only loop, and only while work is really going on.
- With reduced motion switched on, all of it stops. The page must still make sense.

## Tool pictures

Every ready tool has one, in `src/components/tools/tool-picture.tsx`. Point at one to play it again.

- Draw on a 120 by 96 grid with flat shapes: white for the paper or photo, navy and cyan for detail.
- Draw the finished state. Give each moving part a `--from` that says where it came from.
- Choose one field color.
- No faces, no sparkles, no emoji.

## Components

These are the real components, not copies. When a screen needs a part, take the first that does the
job:

- **What is here.** Look in `src/components/` before you make anything.
- **A native element.** Button, field, slider, radio, dialog. It weighs nothing, works with the
  keyboard and opens the phone's own pickers. Style it with our colors.
- **A HeroUI component**, when native falls short: a searchable list, a date range, tabs. Add
  `@heroui/react` back for it, load it only in the tool that needs it, and import only that part's
  styles in `globals.css`.

Do not add a third component library.

### Button

`src/components/ui/button.tsx`. One primary button per step. `outline` is for the second choice.
`ghost` is for icons and tools in a row. Give `end` an icon for a step that opens, takes or gives
something: open a tool, choose a file, download. The label says what will happen: "Make smaller",
"Join into one PDF", never "Submit". While a tool works, the label becomes `<Working>`.

### File picker

`src/components/tools/file-picker.tsx`. The first thing on each tool screen that takes files: a pale
cyan panel with one ink button. It turns amber while a file is held over it. It names any file it
refuses and keeps the work already done.

Pass `photos` in a photo tool: one photo shows large in place of the icon, up to four show as small
squares, and more than four show three and a count. A photo the browser cannot show keeps the icon.

### Input

`src/components/ui/input.tsx`. Always give it a `label` and a `name`. The placeholder is an example,
never the label.

### Format picker

`src/components/tools/format-picker.tsx`. Use a row of choices for a few short options. The chosen
one is ink. Do not hide them in a menu.

### File grid

`src/components/tools/file-grid.tsx`. The chosen files as a grid of small cards: a picture of each
(`<ImageThumb>` for a photo, `<PdfThumb>` for the first page of a PDF), its name and its size, and a
button to take it out. Pass `onMove` when the order matters: each card then shows its place, a mouse
can drag it, and arrow buttons move it on a phone, because dragging is hard there.

Put the grid in `<ToolWorkspace>`, with the choices and the main button in its `panel`. On a phone
the panel stays at the bottom of the screen. From 1024px it is a 320px column beside the files.

### Error message

`src/components/tools/error-message.tsx`. Name the file, say what happened and what to try next. One
bad file never stops the others.

### Result card

`src/components/tools/result-card.tsx`. Shows what the user gets before they pay: name, size in
pixels, old and new file size. If the file did not get smaller, it says so.

### Tool card

`src/components/tools/tool-card.tsx`. Picture, name, what it does. On a phone it is a row; from
1024px it is a card with the picture on top, on a gray step with no border. For ready tools only.
Tools that are not ready are named in the "Coming soon" line under the dark panel and are never
links.

### Job stage

`src/components/layout/job-stage.tsx`. The top of the home page. It shows one finished job at full
size, with a button that opens that tool.

- Four jobs at most, and only from ready tools.
- Show the result itself: a real invoice, not a drawing of one. Text in it is 14px or more.
- One dark label says what Konza did. The numbers in an example add up.
- Each job has its own field color.
- It never changes by itself.

## Screens

The top bar has the logo, then, from 1024px, links to the three tools used most, then, from 768px,
"All tools", which opens every ready tool in a column for each kind. A phone has the menu instead,
with the tools under the same kinds. Each list marks the open tool. Terms, privacy and our email are
in the footer of every page.

The home page is the job stage, all tools by kind, one dark panel with our promise, then one line
naming the tools that are coming. There is one dark panel on a page.

A tool comes in steps, and each step takes the place of the one before, so nobody scrolls past work
they have done:

1. Picture and name, then only the file picker, or the form.
2. The files in a `<FileGrid>` beside a panel with the choices and one main button.
3. The result: the details, the download, a Back button to the files with the same choices, and
   "Continue with" (`<NextTools>`), which names other tools of the same kind.

Several results get one "Download all" button (`<DownloadAllButton>`), never one button each. One
payment covers them all.

- Keep the top of a tool small on a phone: the back arrow and the name on one line, then one or two
  short lines. The picture shows from 640px. The work is what people came for.
- When the work is done, the result heading takes focus and scrolls into view.
- Result details stay outside `<PaymentGate>`. Download buttons go inside it and use
  `<DownloadButton>`. The gate is open in a tool with `isFree` in the registry.
- When a payment is approved, a dialog says so with a check mark. Its one button leads to the
  download. Do not add a dialog for news that can stay on the page.
- A tool with one large thing to work on, such as a PDF page, keeps it on the screen. Its tools are
  a bar of small buttons that stays at the bottom and shows only what fits the selected thing. A
  step that needs room (draw, look at the result) opens in `<Dialog>`. Typing happens on the page
  itself. A control whose effect must be seen, such as size or color, stays in the bar.
- Someone who comes back with an unused payment sees a cyan notice at the top of a paid tool: a
  download icon with the count, and the time left. It shows only what the server has confirmed.
  Never call it a balance or a wallet, because there is no account behind it.
- Say on the tool screen that it is free, or that the price comes before payment.
- A long form, such as the CV or the invoice, comes in steps: one card per step, a bar of steps
  (`<StepBar>`) that can each be tapped, and Back and Next under the card. Next names the step it
  opens. Never put a step behind another one: a user can open any step, and the last step lists them
  all and says what is missing.

## Words

Many users read English as a second language, on a small screen, in a hurry.

- Use short, common words and short sentences. Talk to "you".
- Say "photo", not "asset". Say "make smaller", not "optimize".
- Use real numbers: "59% smaller", not "much smaller".
- Say what went wrong and what to do. Do not blame the user, and do not say "Oops".
- No exclamation marks, no emoji, no hype.

| Say                                                    | Not                          |
| ------------------------------------------------------ | ---------------------------- |
| Your photo is ready                                    | Success! Processing complete |
| This tool cannot use notes.txt. Choose photos instead. | Invalid file type            |
| Not smaller. Try JPEG or a lower quality.              | 0% savings                   |
| Your files never leave your device                     | Enterprise-grade privacy     |

## Before you ship a screen

- It works at 360px wide with no sideways scroll, and in landscape.
- It works with the keyboard alone, and the focus ring shows.
- It copes with a long file name, a broken file and a wrong file type.
- It makes sense with reduced motion on.
- New colors are in `tokens.json`, and `pnpm atlas` passes.
- Someone has used it on a real, cheap Android phone.
