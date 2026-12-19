# How Konza works

```
Phone browser                                   Server
┌───────────────────────────────────┐
│ Next.js pages (all static)        │
│ Tool: choose file → work in       │   only for jobs a browser cannot do
│ memory → download                 │ ─────────────────────────────▶ Go API (no database)
└───────────────────────────────────┘                                 │
                                                                      └─▶ payment provider
```

## Data

| Where          | What may go there                                            | Gone when          |
| -------------- | ------------------------------------------------------------ | ------------------ |
| Memory         | Files, form input, results                                   | The page closes    |
| `localStorage` | Small details the user would retype, such as a business name | The user clears it |
| Server         | Nothing                                                      | Never stored       |

There are no accounts, sessions or cookies, and no database. PostgreSQL was in the first plan and
was dropped on 2026-12-18, because there is nothing to store. Add one only if a feature cannot work
without it.

Free object URLs (`URL.revokeObjectURL`) when a tool closes, and process files one at a time: phones
run out of memory quickly.

## Backend

Go with Fiber, in layers: `routes/` registers paths, `handlers/` deals with HTTP, `services/` does
the work. It answers `GET /health` and, when their keys are set, the payment routes and the CV
writing help. Settings are listed in `backend/.env.example`.

## Writing help

The CV tool can fit the user's words to a job advert. It is off unless the API has
`ANTHROPIC_API_KEY` and the web app is built with `NEXT_PUBLIC_WRITER_URL`. These do not turn
payments on.

- **One call, nothing stored.** `POST /cv/draft` sends the advert and the user's facts to Claude and
  returns new wording, which goes into the form. There is no account, upload or database.
- **Less is sent.** The name, contact details, references and reader's name stay in the browser.
- **The writer cannot change facts with a field of their own.** The answer has no job titles,
  employers, dates or courses, and text for a job without details is dropped. The rules forbid
  invented facts, but free text can still be wrong, so the page tells the user to read every line
  and can put their own words back.
- **Each call costs us money before anyone pays.** Limits: 10 per IP address in 10 minutes, and 200
  a day for everybody. They are in memory and restart with the server, so set a spend limit in the
  Anthropic Console too.

## Payment

[Lipila](https://docs.lipila.io), mobile money only, as in edusync. The user runs the tool, sees the
result's details, pays, then downloads.

```
Browser                          Go API                        Lipila
GET /payments/new ─────────────▶ make a reference with the time
save it in localStorage
POST /payments ────────────────▶ check number and price ─────▶ PIN prompt on the payer's phone
GET /payments/:reference ──────▶ ask for the status ─────────▶ check-status
  every 5 s, for 3 minutes
paid: show the download buttons
first download:
POST /payments/:reference/claim ▶ paid, in time, not used? ──▶ check-status
forget the reference
```

- **No database.** Lipila keeps the payment record, under our reference. The server holds used
  references in memory only.
- **A payment works for 24 hours.** The reference holds the server's time, and `POST /payments`
  takes only one made in the last 10 minutes, so nobody can move the start. The phone's clock is
  never asked. References from before 20 December 2026 hold no time and do not expire.
- **A payment works once.** The first download claims it. It still works for 10 minutes after that,
  so a lost answer or a closed page costs nobody their result. Used references are forgotten when
  the server restarts, so one could then be used again until its 24 hours end.
- **`<PaymentGate showsResult>`** claims as soon as it opens. Use it when the result can be read in
  the page without a download.
- **A closed page does not lose a payment.** The reference is saved before the prompt is sent. When
  the user comes back and makes the result again, that payment is checked first.
- **Nobody is charged twice for one reference.** Lipila refuses a repeated reference. After an
  unclear answer the page checks the status; it never sends a second prompt by itself. Lipila does
  not expire an unanswered prompt, so after 3 minutes the user can check again or start again.
- **Some tools are free.** They have `isFree` in `registry.ts`, never ask for payment, and leave an
  unused payment alone.
- **One price for every other tool,** set by `PRICE_ZMW` on the server. The browser sends back the
  price it showed, and the server refuses a different one.
- **No webhook.** A status check is the only proof of payment.
- **Limits against flooding a phone with prompts:** 5 tries per number and 30 per IP address in 10
  minutes. The counts are in memory, so they work per server: run one, or move them to a shared
  store.
- **Logs never hold a phone number.**

The file is made in the browser and the lock is there too, so a technical person can skip it.
Stopping that means making the file on a server, which means uploading what people type and choose,
so we accept it. No such trick reaches another person's money, files or number.

Payments are on when the web app is built with `NEXT_PUBLIC_API_URL`. Without it every download is
free.
