# Skyra design language

The app is plain, dark and quiet so the lesson is the loudest thing on screen. It should feel like a calm developer tool (T3 Code, Vercel) that happens to have a sky in it. One blue for the thing you press. Gold only when you learn something. The sky shows up in a few small places and nowhere else.

`brand/ui3.html` is the reference mock. When this file and the mock disagree, the mock wins and this file gets fixed. `brand/ui.html` is the first version and `brand/ui2.html` is a rejected one, both kept as history only.

The founder expects the real app to end up better than the mock. Improving on it is welcome as long as it stays inside these rules.

## Colour

Dark only for now.

| Name | Value | Used for |
|---|---|---|
| Night | `#000` | the window |
| Surface | `#111111` | sidebar, cards, pad, composer |
| Raised | `#171717` | your own messages, plain notes |
| Text | `#f5f5f5` | everything you read |
| Second text | `#a1a1a1` | descriptions, labels, idle icons |
| Faint text | `#6b6b6b` | placeholders, group labels, axis text |
| Line | white at 8% | edges of panels, dividers |
| Input line | white at 11% | edges of things you can press or type in (22% on hover) |
| Hover | white at 4% | hover fill (6% for the selected sidebar row) |
| Blue | `oklch(0.571 0.21 264)` | the main action |
| Blue, light | `oklch(0.68 0.19 264)` | focus ring, graph line |
| Star gold | `#ffd479` | you learned something |
| Soft red | `#ff8f8f` | the step that went wrong |

Greys are true neutral. No blue or navy tint on surfaces, text or lines.

Blue fills the main action of a panel (Continue, Check, Check my work, Open my folder) and nothing decorative. Gold is only for stars and the line that says you learned something. Soft red is only for the learner's mistake, as text, a faint 8 to 10% fill or a 3px bar on the left of the line, never a solid red block.

Colour never carries meaning alone. Gold comes with the star mark, red comes with words that point at the step.

## Type

Inter everywhere. No second typeface for headings, no monospace, no uppercase labels.

| Role | Size | Weight |
|---|---|---|
| Wordmark (first run) | 44 | 700, tracking -0.04em |
| Title | 28 | 600, tracking -0.02em |
| Heading, top bar | 17 | 600 |
| Body | 16, line height 1.55 | 400, 600 for emphasis |
| Second line | 14 | 400 |
| Sidebar group label, row details | 13 | 400 |
| Key hint, axis text | 12 | 400 |

Nothing under 12. Numbers that change (readouts, star counts, answers) use tabular figures so they don't jiggle. The wordmark is lowercase "skyra" with the four-point star to its left. The learner's handwriting is their own ink (the mock fakes it with Caveat).

## Shape and spacing

| Thing | Radius |
|---|---|
| Sidebar rows, small controls | 10 |
| Buttons, fields, notes | 12 |
| Cards | 16 |
| Pad | 18 |
| Composer | 22 |
| Chips, the pad reference | pill |
| Send button | circle |

Panels are a slightly lighter black with a 1px faint edge. Nothing has a shadow or a glow at rest. A thing gets a border or a shadow, never both, and shadows are only for things that float over the window (a menu, a dialog).

Spacing runs on 4s: 8 between chips, 10 to 14 inside rows, 16 to 22 inside cards, 18 between messages, 24 at the sides of the main column.

Icons are one outline set, 18px, 1.7 stroke, round ends, never inside a coloured square or circle. Anything you can press is at least 32px tall.

## Layout

One window, three columns.

- Sidebar, 296 wide, Surface colour. Wordmark at the top over the sky strip, then search, then chapters grouped by book folder, with reviews due and settings at the bottom. The selected row is marked by brightness only.
- Main column. A 56px top bar with the breadcrumb (book / chapter) and the pad toggle, the conversation in a centred column up to 780 wide, and the composer pinned at the bottom.
- Pad, 400 wide, on the right. Dotted sheet, a header with its tools, and Check my work at the bottom. It slides in and out (P).

The first-run screen takes the whole window, with one centred column 480 wide. Settings is one card of rows, label and description on the left, the control on the right.

Your messages sit on the right in a Raised bubble. The agent's words have no bubble and run the full column. Graphs and exercises are cards in the same column.

## Controls

- Primary button: blue fill, white text. Second button: 1px Input line, no fill. Ghost button: Second text, no edge, hover fill.
- Chip: pill with a 1px edge. Chosen is white with black text.
- Switch: 42 by 24, blue when on, the knob springs across.
- Field: Surface fill, 1px edge, the edge turns light blue on focus.
- Composer: 22 radius, the edge brightens when you type in it. Enter sends.
- Send button: the one place with a gradient (a small night-sky circle).
- Keyboard focus shows a 2px light blue ring.
- Key hints are small outlined keys (`P`, `/`).

## Feedback

- Right: a gold line with the star mark ("Kepler's third law is now in your sky"). Quiet, no banner.
- Wrong: a soft red note that asks a question. Never a big red X.
- Pointing at the pad: a red outlined pill with the pen icon ("Line 2 on your pad"), and the line itself is marked on the pad with a faint red fill and a red bar. Lines after it fade.
- Waiting: three small four-point stars pulsing in turn, with a few words ("Skyra is thinking").

## States

Every screen and card needs these decided before it ships.

- Empty: keep the frame and its heading, add one sentence that says what will be here and how to make it appear. The empty pad and first run may carry a small piece of sky art.
- Loading: draw the final layout straight away with flat grey bars where the values will be, at their real size. Labels and headings show at once. No shimmer, no spinner on a blank screen.
- Refreshing something already on screen: keep the old content until the new arrives.
- Error: inside the part that failed, what happened and what you can do in one or two short sentences, with a button to do it. Never a full-window error.
- Disabled: still readable, and it says why in a few words.
- Clearing or deleting: ask first and name the thing ("Clear the pad?"), or offer undo.

## Motion

- Press: everything you can press shrinks a hair (to about 97%) and springs back.
- Arrive: new messages rise about 10px with a small spring. Panels like the pad slide, they never pop.
- Star: the one big moment. A plain gold star leaves your answer, crosses the window in about 0.8s and lands in the sky strip, then pops in and its line draws. No glow, no ring.
- Timings: press 100 to 160ms, hover 120 to 200ms, panels and dialogs 250 to 450ms. Leaving is faster than arriving (about 70% of the time).
- Things open from where you clicked, starting near full size (95 to 98%), never from nothing.
- Move with position, scale and opacity. Don't animate layout sizes where it can be avoided.
- Nothing loops forever unless it means something (thinking stars mean waiting, a few stars in the sky strip twinkle slowly).
- The Motion setting, and the system's reduced-motion setting, keep fades and colour changes and drop travel, spring and the flying star (the star just appears).

The small spring on presses and switches is on purpose. Don't replace it with flat easing.

## Graphs and scenes

Defaults for Limn scenes drawn in the app.

- 3 to 5 faint gridlines (white at 7%), axes at white 22%.
- One colour per graph, light blue, line 2 to 2.5px, no dot on every point.
- Axis text is 12px Faint text, quieter than the data.
- Label the one point that matters, not all of them.
- The thing you can drag is a white dot with a soft blue halo and a hit area much bigger than it looks (about 26px radius). A dotted guide runs from it to both axes.
- The live readout sits in the card header, right aligned, in tabular figures ("1.00 AU · 1.00 years").
- No legend for a single line. No fills under curves unless the area is the point of the lesson.

## Where the art lives

Only here:

1. The sky strip behind the top of the sidebar. It is the real constellation of the open chapter, with room of its own above search. Stars you have are white, stars to come are faint, lines join the ones you have.
2. The send button.
3. The thinking stars.
4. Empty screens: the empty pad, first run (a field of faint stars behind the column).
5. The moment a star is lit.
6. The small constellation on the Home continue card.

Art is simple shapes (dots, thin lines, the four-point star) in SVG or the native equivalent. No pictures, no generated images, no mascots for now. Everywhere else stays plain. If a screen starts to look like a game, art comes out.

## Wording

Drafted by Gemini 4 Hydrogen (our copywriter), then edited so that every line already in the mock stays as the founder saw it. New strings for the app go through the same rules.

### How Skyra talks

1. Write like a calm older student sitting next to the learner. Plain words, no hype, no exclamation marks.
   Like this: "Before I show you, make a guess."
   Not like this: "Let's dive into this exciting topic together!"
2. When the learner slips, ask a short question or give a next step that points at the spot. Never say wrong, incorrect or mistake.
   Like this: "Not quite. Drag the planet to 2 AU, read the year, then guess again."
   Not like this: "Incorrect. That is not the right answer, try again."
3. When they get it right, confirm it in one plain sentence. No praise words, scores, levels or streaks.
   Like this: "Right, 8 years. That one is yours now"
   Not like this: "Amazing job! You earned 50 points and kept your streak."
4. Use Skyra's own words and always the same ones: folder, book, chapter, page, pad, star, sky, review, guess, hint, agent. Sky words only where a star is really involved.
   Like this: "Kepler's third law is now in your sky"
   Not like this: "Clear skies tonight. Ready to launch your next orbit?"
5. A number always says what it counts, and a disabled control says why.
   Like this: "4 reviews due", "Write on the pad first"
   Not like this: "4", a grey button with no reason
6. An error says what happened, then what the learner can do, without blame, codes or jargon. An empty place says what belongs there and how to fill it.
   Like this: "Skyra cannot find your books folder at {folder}. Put the folder back, or choose its new location."
   Not like this: "Error 404: path missing. Verify your configuration."
7. Sentence case everywhere. A button is a verb, or a verb and a noun, three words at most.
   Like this: "Choose folder", "Check my work"
   Not like this: "Select Target Directory", "Submit Your Final Calculation"
8. Keep every line literal. No idioms, slang, puns or em dashes, so it survives translation (Arabic first).
   Like this: "Pick up where you stopped"
   Not like this: "Jump right back into the swing of things."

No emoji anywhere in the UI. No "Get started", "Learn more" or "Welcome back". No template nouns like Items, Records or Status.

### Strings

Variables are in curly braces. The agent writes its own sentences in lessons, so rows marked "pattern" show the shape it should follow, not fixed text. If two places mean the same thing they use the same words.

First run

| Where | Text | Note |
|---|---|---|
| Under the wordmark | Learn anything from your own books. Two things and you're in. | |
| Folder row, books found | {folder}, {count} books found | "1 book found". Button: Change |
| Folder row, not chosen | Choose a folder of books | Button: Choose folder |
| Folder row, no books | No PDF books in {folder} | Button: Choose folder |
| Agent row, signed in | {agent} is signed in on this computer. | Shows "Ready" |
| Agent row, not signed in | {agent} is not signed in | Button: Sign in |
| Agent row, none installed | No supported agent installed. Install Claude, Codex or Gemini, then check again. | Button: Check again |
| Main button | Open my folder | |
| Main button, disabled | Choose a folder first / Sign in to an agent first / Choose a folder and sign in first | Reason shown under it |
| Small print | Skyra runs on the Claude, Codex or Gemini subscription you already have. Your files stay on your computer. | |

Home and sidebar

| Where | Text | Note |
|---|---|---|
| Title | Pick up where you stopped | |
| Continue card | {chapter}, then "{book}, page {page}. You were on {topic}." | Button: Continue |
| Continue card, nothing started | Open any book below to start your first chapter. | |
| List headings | In this folder / Due for review | |
| Book row | {pages} pages, {count} chapters started / {pages} pages, not started / {pages} pages, finished | |
| Review row | {concept}, then "Learned {days} days ago" | Button: Review |
| Composer | What do you want to learn today? | On Home |
| Composer | Ask anything, or work it out on the pad | In a chapter |
| Sidebar search | Search | |
| Chapter row | Page {page}, {topic} / Not started / Finished | |
| Reviews | {count} reviews due / No reviews due | "1 review due" |
| Stars | {count} ★ | A chapter not started shows "0 of {total}" |

Lesson and exercise

| Where | Text | Note |
|---|---|---|
| Guess | Before I show you, make a guess. {question} | pattern |
| Wrong guess | Not quite. {next step or question} | pattern |
| Right guess | Right. {plain explanation} | pattern |
| Star lit | {concept} is now in your sky | |
| Graph caption | Drag the point | Only until the learner has dragged once |
| Exercise header | Exercise {n} of {total} | |
| Buttons | Check / Hint / Show answer | |
| Right | Right, {answer}. That one is yours now | |
| Wrong, first try | Not yet. {question about the first step} | pattern |
| Wrong again | Still not quite. {smaller question} | pattern |
| Nothing entered | Write a number first. | |
| Hint, none left | No hints left for this exercise. | |
| Show answer | The answer is {answer}. {short walk through} | pattern |

Pad and check my work

| Where | Text | Note |
|---|---|---|
| Empty pad | Work it out here with your pen or mouse | |
| Tools | Pen / Eraser / Undo / Clear pad | |
| Clear, asking | Clear everything on the pad? | Buttons: Clear pad / Keep working |
| Check button | Check my work | Disabled reason: Write on the pad first |
| Reading | Reading your pad | With the thinking stars |
| Every line right | I read your working on the pad. Every line is right. | pattern |
| First wrong step | I read your working on the pad. {what is right so far} | pattern |
| | This is the first step that goes off. You wrote {step}. {question} | pattern |
| | Fix that line and the rest follows. I'm not giving you the final answer. | |
| Pad reference | Line {n} on your pad | The red pill |
| Cannot read it | Skyra could not read {part} on your pad. Write it a little clearer and check again. | |

Waiting

| Where | Text | Note |
|---|---|---|
| Agent working | Skyra is thinking | |
| Taking long | Still thinking. This one is taking a little longer. | |
| First open of a book | Opening {book} and finding its chapters | |
| Reading a page | Reading page {page} | |

Errors

| Where | Text | Button |
|---|---|---|
| Agent signed out | {agent} is not signed in right now. Sign in and try again. | Sign in |
| Limit reached, reset known | Your {agent} subscription reached its limit until {time}. Come back then, or switch agents in settings. | Open settings |
| Limit reached, reset unknown | Your {agent} subscription reached its limit for now. Try again later, or switch agents in settings. | Open settings |
| No internet | Skyra cannot reach {agent} without an internet connection. Check your connection and try again. | Try again |
| Page unreadable | Skyra could not read page {page} of {book}. Try another page, or type what is on it in the chat. | |
| Folder gone | Skyra cannot find your books folder at {folder}. Put the folder back, or choose its new location. | Choose folder |
| Graph failed | Skyra could not draw that graph. Try again, or continue in words. | Draw again |
| Unknown | Something went wrong on Skyra's side. Try again, or reopen the chapter. | Try again |

Empty places

| Where | Text |
|---|---|
| No books | No PDF books in {folder} yet. Add some, or choose another folder. |
| Nothing started | Nothing started yet. Open a book to begin its first chapter. |
| No reviews | No reviews due. Concepts come back here when it is time to see them again. |
| Search, no match | Nothing matches "{query}". Try another word. |

Settings

| Label | Description |
|---|---|
| Agent | Skyra uses the subscription you already have. |
| Language | The agent answers in the language you write in. |
| Guess before the answer | Ask me to predict before explaining. |
| Notes in my folder | Keep what Skyra remembers as plain files next to my books. |
| Motion | Springy movement and the star animation. |
| Open the pad | Shows its key, P. |

Reviews

| Where | Text | Note |
|---|---|---|
| Remembered | You still know this one. {concept} stays in your sky. | |
| Forgotten | That faded a little, and that is normal. Let's walk through {concept} again. | No guilt |

## Don't

Things that were tried and rejected. Don't bring them back without asking.

- A blue or navy tint over the whole UI, glows, gradients on cards and buttons, light that follows the cursor (v2, "slop").
- A display font for headings.
- Brass, engraving, serif or museum looks. Pixel art. HUD-style star charts. Soft-glow space art. AI-generated images.
- A big sky panel inside the app. The sky is small and lives in the spots above.
- Anything game-like: points, XP, levels, confetti, streak pressure.
- A bare dot as a bullet inside pills (the pad reference uses the pen icon).

Suggested by taste-skill and declined by the founder, so leave these as they are: Faint text stays `#6b6b6b`, the Exercise screen keeps both blue buttons (Check and Check my work), graphs keep the left axis line, presses and switches keep their spring.
