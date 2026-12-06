# Addendum 28 — The table of contents, and notes filed under it

From Ken, for the instructional book:

> In the instructional book section, there needs to be a table of contents. So
> where you can define all your chapters ahead of time and add chapters as you
> go. That will create chapters on the timeline as you create those. And in the
> notes section, you need to be able to drop notes into those areas. So you have
> a table of contents that you fill out that also populates the research
> section. So when you bring in some rough notes, you can divide it into those
> sections without dropping it in as beats, but it'll show up in the research
> section under those defined chapters. And it'll tell you, like in a
> screenplay, if you used that note or not… in the research section, as you do
> your table of contents and as you add them, the research section on the top
> will have table of contents and it will list them in boxes. So when you select
> that, and you put anything in the notes section, you can just drop it in and
> it'll show up in the research section. Then in the outliner, those beats that
> you put in with subsections will show up as beats in the timeline under that
> chapter and section.

And, a minute later:

> Also for chapters, you need a title of the chapter. In the dialog box so when
> you create a chapter in the table of contents you will need to eventually put
> a title of what that's about and that will be separate from the actual chapter
> name so for example chapter one Mathematics, and then you have the subsections
> division, multiplication, addition, subtraction, as subsection 1.1, 1.2, 1.3,
> etc.

## 1. The audit, and what it paid

**The twenty-sixth time**, and it paid most of the structure.

| What the ask names | What it already is |
| --- | --- |
| A chapter | A `chapter` story marker (addendum 19 §1) |
| *Chapter One* | Derived from where the chapter falls (addendum 02 §12a) — nowhere to type it |
| *Mathematics* | The marker's `title`, typed |
| *what that's about* | `page.summary` on the marker (addendum 19 stage 4) |
| *1.1, 1.2, 1.3* | `structureNumbers`, stored nowhere (addendum 16 §15) |
| Defining chapters ahead of time | The Outliner's Chapter row (addendum 19 stage 1) |
| A note becoming a beat | `addResearchRow` → `promoteRow` (addendum 06 §5) |

So Ken's second message is **already built**, and the answer worth giving back
is that there are *three* things rather than two: the number (derived), the
title (*Mathematics*), and what it is about (the summary). The example runs
exactly as he wrote it — measured on a fixture, the shelf reads `1 Mathematics`,
`1.1 Division`, `1.2 Multiplication`, `1.3 Addition`, `1.4 Subtraction`.

**Where the table of contents lives was the one real question**, and Ken chose:
the Outliner is it. That is the right answer for the room's own reason — a
second screen that defined chapters would be a second answer to what this
book's chapters are, which is the fault addendum 20 removed twice (§15c, §9u).
So the research room's table of contents **defines nothing**. It reads.

## 2. What was missing, and the fault it found

Two things: **a note could not name where in the book it belongs**, and **the
research room had nowhere to show that**.

And one fault, which is the more important half. `usage`, `usedAt`,
`usedInBeatIds` and `usedConfirmed` have been on a research item since 0001 and
**nothing has ever computed them** — `markResearchUsed` sets a flag by hand.
So a note went on reading *used* after the beat it fed was cut, and read
*unused* the moment it was really written unless somebody remembered to press
something. Ken asked for the light *like in a screenplay*; the screenplay side
has had the right answer since the Character Creator was built (addendum 08 §2:
*used is a reading, never a stored flag*), and research had the wrong one.

### The record

`place` on a research item: **one `StoryEntityRef`**, naming a chapter or a
section. `story_marker` joins `storyEntityTypeSchema`, the **sixth** time that
list has been the whole answer (after `arc_point`, `thread_node`, `theme`,
`motif`) and the first time it is a *place in the book* rather than a thing in
the story. It is not called `chapter`, because the record is a story marker —
an episode in a series and a story in a collection too, which is why addendum
22 §7a renamed `chapterSpan` to `divisionSpan`.

Migration 0064 is two columns and no table, `story_links`' own shape
(`place_type` text, `place_id` uuid), with **no foreign key**: a note pointing
at a deleted chapter reads as unplaced by itself, where a cascade would
silently rewrite the writer's filing.

### Three rules

**A place is a reference and never a folder.** A folder named *Chapter 3* would
be a second record of one fact — rename the chapter and it says the old name,
move it and it does not follow, delete it and it is an orphan holding notes
about nothing. It is addendum 09 §12 in the other direction: there a spoken
group is a word on the note and never a folder, here a chapter is a place in
the book and never a shelf beside it.

**One place, and the chapter above it is a reading.** A note under section 1.2
is under chapter 1 because that is where 1.2 falls, so moving the section moves
the note with nothing run — `divisionSpan`'s argument, which addendum 25 leaned
on three times.

**How far along a note is, is read.** `noteProgress` gives three lights, which
is Ken's choice and the better one for a textbook: while a book is being
planned most notes sit in the middle for weeks, and a red light that never
moves stops being read — the validator's *not crying wolf* rule (addendum 18
stage 3) pointed at a colour.

- **unfiled** — nobody has decided where it goes.
- **planned** — filed under a chapter or section, or an outline row references
  it, but nothing in the manuscript has come from it.
- **written** — a beat that **still exists** came from it.

`usedInBeatIds` is honoured as the older spelling, filtered through the beats
the project actually has. That filter is the whole fix, and a test asserts it:
the stored flag still says `used` and the light no longer does.

## 3. The screen

**Table of contents**, first in the research side menu, on an instructional
book alone — absent rather than greyed elsewhere, a screenplay having no
chapters to file against. The chapters are drawn as **boxes** (Ken's word and
the right shape: a box is something you can aim a note at, where a column of
text reads as a menu), wrapping rather than scrolling sideways for the Note
Sorter's reason — you cannot drop a note onto a box that is off the screen.

Dropping a note on a box files it there. `filingOffer` says what the drop would
do before it can be asked for and `fileNoteUnder` refuses the same things again
— `trackRemoval`'s shape. A note has one place, so a second drop elsewhere is a
**move** and says so. The note **keeps the folder it is in**: where in the book
and which shelf are two questions, and answering the second would lose the
writer's own filing.

There is **no *+ Chapter*** here, and a line says where they come from.

### What driving it caught

Four things, and all four are this project's own lessons in a new place.

**The title was said twice** — the room's header already names the selection,
so the panel's own `h3` was a second copy on one screen.

**The room's note count contradicted the boxes**: it counts the *folder's*
items, so beside boxes reading 1 note each it drew `0 notes`. The room already
suppresses that figure for panels that are not folders; this is one.

**`1.1. Division` has a stray dot.** Books set a chapter with a full stop and a
multi-level number without one: *1. Mathematics*, then *1.1 Division*.

**A screen reader heard `1Mathematics`** — the number and the title are two
elements with only a CSS gap between them, and a gap is not a space. The box is
named by `describeContentsRow`, the one sentence that names a row, so what is
said aloud and what is drawn under the boxes cannot disagree.

## 4. Where the code is

| | |
| --- | --- |
| The module | `packages/domain/src/chapter-notes.ts` |
| The record | `place` on `researchItemSchema`; `story_marker` in `entities/links.ts` |
| The screen | `apps/desktop/src/renderer/components/ContentsPanel.tsx` |
| The way in | `ResearchWindow.tsx` — `selection.kind === 'contents'` |
| The table | `packages/supabase/migrations/0064_note_place.sql` |
| Sync | `sync-mapping.ts` — `place_type`, `place_id` |
| The chapter's page | `ChapterPageDialog.tsx`, opened by the room (§4a) |

## 4a. The way through to a chapter's own page

Ken sent §1's second message **three times, word for word**, which in this
project has meant one thing five times now (addendum 20 §15c, §16b, §16c,
addendum 25 §4d, §4f). Driving it named which of those it was.

**Everything he asked for was there and none of it was reachable from where he
asked for it.** On a textbook `File ▸ Chapter page…` is present
(`hasChapterPages` is `isProseFormat || series`, and `isProseFormat` takes
`instructional`), and its dialog offers exactly the three things his sentence
separates — measured on Ken's own example:

| What he said | What the screen calls it | Where it comes from |
| --- | --- | --- |
| *chapter one* | **Show Chapter 1** | Derived. Nowhere to type it. |
| *Mathematics* | **Its name** | The marker's title, typed. |
| *a title of what that's about* | **What this chapter covers** | `page.summary`, typed. |

So there was no missing feature and no broken mechanism: there was **no route
from the table of contents**, which is the screen his sentence names. The panel
that shipped an hour earlier had none, which is §15a's fault in an hour-old
panel — *a route needs a test per gesture, not per screen*, and the chapter
dialog's nine tests all open it directly.

**A route, never a second copy.** The obvious build is a title box and a
summary box on the panel, and it is wrong for the reason addendum 20 §15c
removed from Layout twice: a second pair of controls that set a chapter's name
is a second answer to what the chapter is called. So the panel has a press and
a double-click, both opening the chapter page's own screen, and it is **absent
on a section** — a section is not a chapter and has no page, which is this
room's own idiom for *not here*.

The **room owns the dialog** rather than asking the workspace to open it, for
the Layout room's reason (addendum 20 §9d): a route that only works while the
workspace is in front of it is not a route, and every room goes to a second
monitor (addendum 02 §8). There is no spread here, so no box is drawn and no
pages are laid.

### What driving it caught

**One row, two spellings of its own number.** The box drew `1 Mathematics` and
the heading an inch under it read `1. Mathematics`, because the box wrote the
number out and `describeContentsRow` wrote it out again — §3's *books set a
chapter with a full stop* having reached the sentence and not the thing beside
it. `contentsNumber` is the one reading both ask.

**The route ran on mid-paragraph.** A control with padding inside a sentence
that wraps around it reads as neither a button nor prose. It is on its own line
with its note under it — *which control a note belongs to is said by the gap*
(addendum 09 §14a) — and the note has **a rule of its own** rather than
reaching for `.small`, which has never had one on its own in this stylesheet:
that addendum's own finding, one stylesheet over.

## 5. What is not built yet

Named rather than half-built, in the order they should come:

1. **A chapter made in the Outliner lands on the timeline as it is made**,
   rather than on a separate *Add to track*. Ken's *that will create chapters on
   the timeline as you create those*.
2. **A filed note becomes a beat under its own chapter and section**, which is
   `addResearchRow` + `promoteRow` pointed at the place the note already names,
   so the Outliner puts it in the right chapter without being told.
3. **Notes filed in bulk** from the Note Sorter and the phone inbox, both of
   which already produce research items and so need only the place.

---

## 4b. Organising the rough information, before it is a chapter

From Ken, narrowing §1:

> I just wanna be able to create the chapters and sections and be able to take
> research and organize it per the sections, not actually create beats of
> everything. I just want a list of things so I can organize the rough
> information before I start crafting it into an actual chapter section.

**It was already built, in the Outliner**, and this was measured end to end
before anything was written rather than assumed:

- `+ Chapter`, `+ Section`, `+ Subsection`, `+ Note` and `+ Idea` on an
  instructional book, numbering themselves 1 and 1.1 as they are made.
- A research note filed **under a section** — `addResearchRow` takes a
  `parentId`, and the Outliner's drop handler passes one.
- The research shelf standing beside the rows to drag from (addendum 06 §3 put
  it there for exactly this).
- And **nothing reaching the manuscript**: after making a chapter, a section
  and filing a note under it, the document holds no new units, no new beats and
  no story markers at all. Promotion is `Add to track`, a separate press.

So Ken's whole sentence is the Outliner's own empty state, which reads
*everything here is a plan until you send it to the manuscript*.

### What was actually missing

**The door.** He keeps saying *in the research section*, and this panel — the
one screen in Research about chapters — named the Outliner twice in prose and
could not reach it:

> The chapters are the Outliner's.
> Nothing to list yet. Add chapters and sections in the Outliner…

That is addendum 10 §8's rule exactly — **a route is only a route where it
exists** — and addendum 20 §15c's one room over. So *Open the Outliner* is a
button here, running the **same three-way the title bar's own Outliner button
runs** (a popped-out pane, the Outline page on a book, the room elsewhere), so
there is one answer to where the Outliner is rather than a second that could
drift. Research closes behind it: this goes somewhere rather than opening a
second thing over the first.

**No second screen was built**, which §3 already decided and is worth keeping:
a Research screen that made chapters would be a second answer to what this
book's chapters are, and this room has removed that fault twice (addendum 20
§15c, §9u).

### Driven, and the fault it caught

Pressing it closes Research and lands on the Outliner with all five row kinds
offered. And looking at the panel caught a contradiction nobody had reported:
the header read **No chapters yet** while a box reading **1. Chapter One** sat
under it. The sentence counts **chapters** and the boxes are **rows**, so a
book with sections and no chapter markers had two readings of one screen
denying each other — §3's own note-count fault a second time. It names what is
drawn now (*1 section, and no chapters yet*), in the format's own noun, and a
test pins that the sentence may never deny what the boxes show.

The route also read as prose rather than a control — a flat `ghost` button
above its own note — which is §4a's finding on this very panel; it is a raised
button now.

---

## 4c. The Outliner's chapters, as boxes — and the drag that had no source

From Ken, after §4b shipped:

> So in the research section, I'm doing an instructional book. Uh, it has a
> section for the outliner that creates chapter one. **We don't need that
> anymore.** But what I really want is **not necessarily a connection between
> the outliner and the research**, but I wanted when you hit table of contents,
> it gives you categories. Not that it affects the outliner, but it gives you
> **automatic categories for you to drop things into**… **just so the outliner
> chapters and sections show up under the table of contents in little boxes**
> or whatever categories so you can drag and drop your um, whatever research
> you have and organize it under those names. **Nothing complex.**

This is the third time on one ask, and §4b's answer is now the thing he asked
to remove — which is the correction worth keeping: **§4b was right that the
Outliner already does the work, and wrong to answer with a door.** A door takes
him out of the room he said he wanted the boxes in. He said *in the research
section* three times.

### Why there were no boxes

`contentsShelf` read the **manuscript** and nothing else: `file.markers` for
the chapters, `unitsInStoryOrder(file)` for the sections. A chapter planned in
the Outliner is an **outline item** and reaches neither of those until *Add to
track* is pressed — and the whole of what Ken is doing is planning, before
anything is promoted. So on his book this screen drew the one seeded unit and
nothing else, which is exactly what he reported each time.

Not a missing feature and not a broken mechanism: **a reading that was right
about the manuscript and silent about the plan**, on a screen whose whole
purpose is sorting material that is not written yet.

### What was built

**`outline_item` joins `storyEntityTypeSchema`** — the **seventh** time that
list has been the whole answer (after `arc_point`, `thread_node`, `theme`,
`motif` and `story_marker`), and **no migration**: 0064 made `place_type`
**text** for 0060's reason, so a note may name an outline row with nothing in
the database changed. `NotePlace` gains a third kind, `plan`, and `placeKey` is
the one string that identifies all three so nothing compares three pairs.

`contentsShelf` then lists **two groups**, and three rules hold them.

**A row that has become a chapter is listed once.** `boundMarkerId` and
`boundUnitId` have said which outline rows are promoted since addendum 19 §2,
so a promoted row drops out of the plan half by itself and no box is drawn
twice. It is checked against the records actually there — a chapter deleted
from the book leaves the row behind, and a row drawing no box at all would read
as the plan having gone with it.

**The two groups are not interleaved.** A plan has no place in the story order
— that is what makes it a plan — so there is nothing to interleave it with, and
a list that guessed would stand a chapter nobody has written between two that
are. The manuscript's rows first in the story order, the Outliner's after them
in the outline's own order, each group named on the screen (*In the book*,
*Planned in the Outliner · not in the book yet*) and the second group named
only when there is a first to tell it from.

**Filing against a plan changes nothing in the Outliner**, which is Ken's own
sentence. `fileNoteUnder` writes one field on the research item and touches
nothing else — not the row, not its title, not a new row referencing the note —
and a test asserts the outline's items are byte for byte what they were.

### The half that would have lost a morning's sorting

A plan row drops off the shelf the moment it is bound. So without something
more, the notes sorted under it would be **perfectly stored and drawn nowhere**
— the writer presses *Add to track*, the chapter appears in the book, and
everything they filed under it vanishes.

`placeNow` is that something: **the place a stored place means now**. A note
filed under a plan row is filed under whatever that row *became*, read through
`boundMarkerId`/`boundUnitId` every time. Nothing is rewritten on promotion,
nothing is stored, and where the binding names a record that has gone it
answers with the plan again — the same answer the shelf gives, so the box comes
back. It is this module's own sentence (*one place, and the chapter above it is
a reading*) pointed at the binding rather than at the story order.

Driven: a note sorted under *1.2 Division* while nothing was promoted, then
*Add to track* on the chapter — all three boxes move into **In the book**, the
group heading disappears because there is only one group left, and the note is
under the section it was sorted into, now a section of the manuscript.

### The fault the screen found, which the tests could not

**There was nothing to drag.** This panel takes the whole of the room's middle,
so while the table of contents is showing, the note cards are drawn **nowhere**
— the boxes were a drop target with no source on the screen. §4's own test
supplied `dragging` as a prop, which is precisely the shape of test that cannot
see this: it proves the drop and never asks where the writer picks anything up.

That is addendum 06 §3's lesson one room over — the Outliner puts the research
shelf *inside* itself for exactly this reason, and Ken's own objection quoted in
addendum 09 §15 (*you'd have to have the sculptor or the outliner up and be able
to drag it into a specific place*).

So the panel carries a **shelf of what is not placed yet**: every living note
`noteProgress` reads as `unfiled`, as draggable chips, under the header and
above the boxes — what you are sorting, then where it goes. **Absent once
everything is placed**, the header sentence already saying so.

Three decisions on it. **What is in the air has one answer**: the shelf tells
the room (`onDragNote`) rather than keeping a second piece of drag state the
boxes would then have to read beside the room's. **One control, two doors**
(addendum 20 §16d) — the chip is draggable, which is the gesture Ken asked for,
and a press files it into the chosen box, which is the only path a keyboard can
reach (addendum 26 §2's rule: *the press is the act and the drag is the
browser's*); both read the same `filingOffer`. And with **no box chosen the
press opens the note** rather than refusing, a control that can only refuse
being one a writer stops trusting.

### Driven

Measured in Chromium against the real preview build, from an empty
instructional project: a chapter and two sections made in the Outliner and
nothing promoted, then Research ▸ Table of contents.

- Five dashed boxes under *Planned in the Outliner*, numbered 1, 1.1, 1.2, 1.3,
  2, 2.1 — `outlineNumbers`, derived, nowhere to type one.
- A real HTML5 drag of a chip onto *1.2 Division*: the sentence reads *File
  “New note” under 1.2 Division. The note itself does not change.*, the box
  reads **1**, and the note stands under it with the **Placed** light.
- *Open the Outliner* is gone.

Two things only looking caught. **The dashed edge said nothing**:
`border-style: dashed` alone is a dash pattern in `--border` against a
near-black panel, which from a foot away is a solid line — the colour goes with
the style now, which is addendum 02 §4b's `.ghost` fault the other way round (a
dashed style with a transparent colour). And **the first group was unnamed
while the second was named**, so the book's own chapters read as the screen's
preamble; both carry a heading, and the heading appears only where there are
two groups, a heading over the only list on a screen saying nothing.

### Deliberately not built

- **No chapter is made here**, §3's decision kept for the third time: a
  Research screen that defined chapters would be a second answer to what this
  book's chapters are.
- **No subsections as boxes.** Ken said chapters and sections, and the
  manuscript half lists exactly those. A note hanging under a section in the
  Outliner is a thing the writer knows rather than a place in the book — the
  rail's *a note gets no dot* (addendum 16 §15) pointed at a box.

---

## 4d. The section the project is born with

From Ken, sending §4c's ask back **word for word**.

§4c had shipped minutes earlier, so the easy explanation was that he had not
looked yet. That explanation is not available in this project, and checking it
was the first thing done rather than the last: `apps/web`'s `prebuild` runs
`scripts/build-preview.mjs`, which rebuilds the renderer from source on every
deployment and copies it to `public/preview`, none of which is checked in — and
running it here puts *Planned in the Outliner* in the shipped bundle with *Open
the Outliner* gone from it. The deployment was not stale. So the repeat meant
what it has meant every other time.

### §4c removed the wrong thing

His first sentence is:

> it has a section for the outliner that creates chapter one. **We don't need
> that anymore.**

§4c read that as the *Open the Outliner* route §4b had just added, removed it,
and was wrong. Driving a **fresh** instructional book straight to Research ▸
Table of contents — without touching the Outliner, which is the state anybody
is in when they first look — draws exactly one thing:

| | |
| --- | --- |
| Sentence | *1 section, and no chapters yet. Add chapters in the Outliner…* |
| Boxes | **1. Chapter One** |

That box is `createProjectFile`'s seed (`project-file.ts`: every project is born
with one unit, titled *Chapter One* on a prose format and *Opening Scene*
otherwise). It is **a section** — `nounsFor('instructional').unit` is *Section* —
**that is called Chapter One** and that the writer never made. His sentence
describes it exactly, word for word, and reading it as a button was reading past
the thing he was looking at.

It is also §3's and §4b's fault a **third** time, in the one place it costs
most: a sentence reading *no chapters yet* standing over a box that names a
chapter — and here the box is not merely a label but **a thing a writer is
invited to aim research at**.

### The rule

**A box is a place in the book, and the starting section nobody has touched is
not one.**

`seedOnly` in `contentsShelf` identifies it by **what has happened to it rather
than by its name**: a title here is the *program's*, so a rule about the words
would be a rule about one seed in one format, and would say nothing about the
next. Four signals say a writer has been here, any one of which is enough —

- a chapter marker on it,
- writing in it (any beat with a manuscript element),
- a note filed under it,
- an outline row promoted into it (`boundUnitId`).

— plus the clause that makes it unambiguous: it is **the project's only unit**.
A book with a second section has had somebody's hand in it, so **nothing anybody
made can be caught by this**, which is the half worth testing, a hide being far
easier to get too wide than too narrow. Five of the six new tests are that half:
the box returns the moment a word is written in it, a chapter is put on it, or a
row is promoted into it, and a book with two sections keeps both however empty.

It is a reading, so it stores nothing and it un-hides itself.

### Driven

Measured against the bundle `build-preview.mjs` actually ships.

- **Fresh book**: no boxes, and *No chapters yet. Add them in the Outliner and
  they turn up here, and on the timeline.* — the sentence and the screen
  agreeing for the first time.
- **Fresh book, two chapters and three sections planned in the Outliner**: six
  dashed boxes, numbered 1, 1.1, 1.2, 1.3, 2, 2.1, and **nothing else on the
  screen**. Which is the whole of what he asked for.

One thing looking caught: with the phantom gone there is only one group on his
screen, and `.toc-plans`' rule was then separating the plans from nothing. It is
drawn only where there are two groups.

### The lesson

**When the same words come back, re-read the words before re-reading the code.**
§4c went straight to the mechanism, found a real gap and fixed it, and never
checked its reading of the one sentence that said what to remove — so it removed
something he had not mentioned and left the thing he had. The sentence named a
*section*, named *chapter one*, and said *we don't need that*; all three are
facts about a box that was on the screen the whole time.

---

## 6. The note's own screen, in the middle

From Ken:

> In the research center, when you create a note, I would like a dialog box in
> the center that you can type into, like a beat in a script or something,
> because trying to type it into the sidebar, it just doesn't feel right.

### It is a feeling with a measurement under it

Driven in the real preview at 1440×900 before anything was designed. Pressing
**+ Note**:

| What | Measured |
| --- | --- |
| The writing box | **287 × 204** |
| Where it stood | a 320px column pinned to the right edge, at x = 1120 |
| The middle of the screen | **860px of it empty** |
| Where the cursor was | **on the + Note button** |

So the press made a note called *New note* and then did nothing whatever to help
anybody write it — no box focused, no words selected, and the box it meant was a
quarter the width of the screen, hard against the edge, under a Tags field and a
Folder select and above a Related Elements panel.

That is the whole complaint and it is exact: **this room was treating a research
note as a property of a selection** when it is a thing somebody composes. A beat
opens in the middle with the cursor in it; a scene does; a chapter page does; a
part does. A note did not.

### The screen

`NoteDialog.tsx`, and it is the beat's own chrome rather than a second idea of
what a writing screen looks like — `dialog.note-dialog` joins
`dialog.track-dialog`'s rule for the padding, border, background, colour and
backdrop and **sets its width and nothing else**. A third copy of the chrome
would be a third answer to what a dialog looks like, free to drift the first time
a colour scheme changes.

What it carries: the folder's name across the top left, **✓ Saved as you type**
beside it, and a ×. There is no *Save*, because the room has always saved as you
type and a writing screen with no Save button has to say why it has none rather
than leave a writer hunting for one.

Measured after: **760 × 707** at x = 340 with the writing box at **726 × 414** —
the same note, two and a half times the area, in the middle of the screen. At
1280 × 800 it is 760 × 661 with the writing at 726 × 368; at 1024 × 700, 760 ×
586, the body scrolling, the whole dialog still clear of the foot of the window.

### It is not a second copy of the aside

`NoteFields` was pulled out of `Detail` and is **one component drawn in both** —
the dialog and the right-hand aside render the same four fields writing the same
calls through the same `onUpdate`. That is *a second control onto one field*
(addendum 20 §16d) rather than two screens that could come to disagree, which is
the fault §15c removed from Layout and §9m settled with `ChapterStyleFields`.
What differs between them is the size of the box and where the cursor lands,
which is the whole of what Ken asked for.

The aside was **considered for removal and kept**: it is the room's panel about
the selection, holding the actions, the figures and Related Elements beside the
fields, and taking it away would be removing a panel to fix a dialog. The only
thing it loses is being the only place to write.

### Where the cursor goes is the act's, not the route's

`startOn` is `'title'` or `'body'`, and the two gestures answer differently:

- **+ Note** makes a note called *New note*, so the title is focused **and
  selected** — the first keystroke replaces the name the program gave it rather
  than appending to it (addendum 20 §16e's rule that a field says what was
  typed).
- **A double-click on the card** opens a note that is already named, so the
  **writing** takes the cursor.

This is addendum 25 §4e's `onOpenCharacter` one room over: the act decides, not
the screen. The effect is keyed on the note's id as well as `startOn`, because
opening a second note without closing the first is one open dialog and two
notes, and the cursor belongs in the one now in hand.

### What is tested, and why it is the gesture

`note-dialog.test.tsx`, six tests, and **what they pin is the gesture rather
than the dialog** — addendum 20 §15a's rule, which this room has now been taught
twice. The screen can be perfect and Ken's complaint still stands if *+ Note*
leaves a writer hunting for a box: so what they assert is that the press opens
it, that the cursor is *in it* (`document.activeElement.closest('dialog.note-dialog')`,
not merely focused somewhere), that the name arrives selected, that what is typed
reaches the card, that the × leaves the note behind, and that a double-click
reopens it on the writing. **A dialog nobody is put inside reads exactly like the
one that was there before.**

Writing them caught one thing worth keeping: a note's title is also an
`<option>` in the Related picker, so `getByText` found two of everything. That is
the note being **linkable** rather than a second copy of it, so the assertions
name the card — which is the note read back, and the honest place to look.

### Where the code is

- `apps/desktop/src/renderer/components/NoteDialog.tsx` — the screen.
- `apps/desktop/src/renderer/components/ResearchWindow.tsx` — `NoteFields`
  extracted from `Detail`, the `writing` state, `+ Note` opening on the title, a
  card's double-click opening on the writing.
- `apps/desktop/src/renderer/workspace.css` — `dialog.note-dialog` joined to the
  shared chrome; the header, the 16px title, the deep writing box.
- `apps/desktop/src/renderer/__tests__/note-dialog.test.tsx` — the six gestures.

No migration and no domain change: a note is the record it always was, and this
is where it is written.

---

## 6a. Its bar moves

From Ken, straight after §6: *make the top bar draggable too*.

**The comparison was load-bearing.** §6's ask was *like a beat in a script*,
which was read as a statement about **where the screen stands** — the middle
rather than the right-hand column — and it is also a statement about **what the
screen can do**. A beat's writing screen has moved on the desk since addendum
02 §6d, for Ken's own reason (*when you open a beat you should be able to grab
the top bar and drag it around*), and a note's screen that looked like one and
stood still was like it in every way but the one you find out about by
reaching for it.

### One gesture, one copy

The obvious build is twenty lines in `NoteDialog`: a pointer-down, a
pointer-move on the window, two numbers of state. That is the fault this
project has removed from printing, from the face table, from the running heads
and from the chapter templates — **a second hand-written drag is a second
answer to how far the pointer moved and where a screen may stand**, free to
disagree the first time either is touched.

So `use-moved-dialog.ts` is `BeatDialog`'s own code lifted out and read by
both. Three rules came with it, and they are now the hook's rather than each
screen's:

- **Where it stands is kept nowhere.** Not in the project, which is the
  writing, and not on the machine either — a screen that opens where it was
  left a fortnight ago is one you go looking for. A different note is a fresh
  screen, which is what `opensFresh` says.
- **Being moved is the one state that places it.** A `<dialog>` is centred by
  the browser, so untouched it carries no style of ours at all — measured:
  `style.left` is empty until the bar is grabbed, and `80px` after.
- **A control is a control.** A press on the name, a picker, a switch or the ×
  is that control's and never the start of a drag, or naming a note would
  slide the screen out from under the pointer.

That last one is the half worth recording, because **the guard already existed
and was in the wrong place**: `BeatWriter` wrote out
`closest('input, button, select, textarea, label')` by hand on its own bar, so
the rule lived in one bar rather than in the gesture, and the note's header
would have written it out a second time. It is in the hook now and `BeatWriter`
just hands the handler over. `.writer-bar-grab` became **`.bar-grab`** for the
same reason — a cursor rule named for the writing screen is one the next bar
copies rather than wears.

### Measured in the real browser

jsdom gives every box a zero rect, so a drag is exactly the thing a test cannot
see. Driven at 1440 × 900:

| | |
| --- | --- |
| Opened | x = 340, no inline style — the browser centred it |
| Dragged 260 left and 40 up | x = 80, `left: 80px`, `position: fixed` |
| Dragged hard at the top-left corner | x = −31, y = 0 — it stops where the bar is still reachable |
| Dragged **from the name box** | did not move at all |
| The × | still closes, and the card holds the words |

The bar's cursor reads `grab` where it is a handle, which is how a bar that
moves is told from one that does not.

### Where the code is

- `apps/desktop/src/renderer/use-moved-dialog.ts` — the gesture, once.
- `apps/desktop/src/renderer/components/BeatDialog.tsx` — reads it instead of
  holding it.
- `apps/desktop/src/renderer/components/BeatWriter.tsx` — its private copy of
  the control guard removed; `.bar-grab`.
- `apps/desktop/src/renderer/components/NoteDialog.tsx` — the header is the
  handle.
- `apps/desktop/src/renderer/__tests__/note-dialog.test.tsx` — that this screen
  *has* the gesture and that the × is not a handle. How far the pointer moves
  is the hook's business, so the beat's own assertions are not duplicated here.

Deliberately **not** built: a ⧉ to send the note to a second monitor. That is
§6d's other half and a different gesture — a page drawn inside a window cannot
leave it, and what leaves is a window of its own. Ken asked for the bar.

---

## 7. The outline beside the notes, and the rewrite screen

From Ken:

> Under the research section the organization is not there. I want to be able
> to bundle ideas in folders by dragging from the notes screen into the right
> side bar, which will have the sections or categories from the outline:
> chapter and subsections. This is especially important for instructional
> books… When you click on a note within a folder, double-click it and it
> brings up a rewrite screen like the beat screen, with a side split showing
> you the original note, so you can cut and paste or rewrite, and you can
> place that on the track.

> And that will be tracked as used or unused. Until it is in the timeline
> track it will show as not used. When used, a red X will be placed in the
> corner and it moves to the "used in book" folder.

### The sidebar

On every notes screen (each view, each folder, and Mobile App's *This
project*) a column now stands between the notes and the detail: **Outline**.
`outlineFolders` lists every Chapter, Section, Subsection and Idea row of the
Outliner in the outline's order, each at its own depth, numbered 1, 1.1, 1.1.1
(ideas carry no number). After those come any chapter or section in the book
that the outline does not have.

§4c left subsections and ideas out of the table of contents. Ken now names
them, so the sidebar lists them. The table of contents itself is unchanged.

**Filing is still `fileNoteUnder`**, which writes one field on the note: a
reference to the outline row. That reference is read through the row's binding
(`placeNow`), so promoting a row loses nothing, and the sidebar and the table of
contents agree on where a note is. A phone note dropped on a folder is first
taken into the folder in hand and then filed. Notes filed in a folder are listed
under it, and they can be dragged to another folder. Folders fold. The column
hides with › and comes back from **‹ Outline**. Whether it is shown is
remembered on this computer.

### The rewrite screen

Double-clicking a note in the sidebar, or pressing **Rewrite and place…** in
the detail, opens `NoteRewrite`. The original note sits on the left; nothing
here edits it. **Bring across →** copies the selected words into the rewrite at
the cursor, or the whole note if nothing is selected. The rewrite sits on the
right and is saved as you type into a new `rewrite` field on the research item
(migration 0074, one text column, applied live). The note's `body` stays as it
was captured.

**Place on the track** (`placeNoteOnTrack`) makes a beat out of the rewrite, or
out of the note where nothing has been rewritten. Each paragraph becomes a line
in the format's default style. The beat goes where the note is filed:

- **Section**: at the end of that section.
- **Chapter**: at the end of the chapter's last section.
- **Subsection or idea**: just after the subsection's own beat, and after
  anything already placed there, so notes keep the order they were placed in.
- **Part of the outline that is still a plan**: that part is added to the track
  first. This is the Outliner's own *Add to track*, applied to the highest
  promotable row above the note, so its sections and subsections come with it.
- **Chapter with no section, a note filed nowhere, or an empty note**: refused
  with a sentence saying what to do instead.

### Used means on the track

`noteOnTrack` reads the beats: a note is used while a beat it was placed in (or
an outline row bound to a beat that references it) still exists. *Used in the
book* and *Not yet used* now read this instead of the stored `usage` flag. So a
note moves between them when it is placed or its beat is cut, with nothing run.
*Mark used* with no beat in hand is gone, because it could no longer mean
anything. *Used in the beat I am writing* remains. *Back to not used* now also
releases the beats the note was marked used in.

On the track, a note carries a **red ✕ in its corner**: on its card, in the
sidebar and in the folder window. Each sidebar folder counts *used/total*.

## 8. Research as folders, each openable in a window of its own

From Ken: *on the research screen it has all your rough notes on the screen,
but that research area should be folders with categories. So you can open that
and it'll bring a pop-up box that you can take to another monitor… and you can
see your research.*

*All research* now shows the research folders as tiles: each tile has the
folder's name, its note count, how many of those notes are used, how many
subfolders it has, and the first few note titles. Clicking a tile shows that
folder's notes in the room. **⧉** or a double-click opens the folder in its own
window. In the desktop app that is the `folder:<id>` pane, a real OS window that
can be dragged to the other monitor. In the browser preview it is a pop-up
window. The window edits the live project like every other pane window.

`ResearchFolderView` draws the window. The notes are listed down the left, each
with its red ✕ when used. The chosen note is on the right to read and edit.
**Up** and the subfolder chips move through the tree. A double-click opens the
rewrite screen there too. Where the program has no windows to open, the same
view opens as a movable box. **Show every note instead** brings the flat list
back. A folder's own screen also offers **⧉ Open this folder in its own
window**.

### Where the code is

- `packages/domain/src/note-rewrite.ts`: `outlineFolders`, `setNoteRewrite`,
  `textToPlace`, `placeNoteOnTrack`.
- `packages/domain/src/selectors.ts`: `noteBeatIds` and `noteOnTrack`. The
  `used` and `unused` views, `unusedResearch` and `usedResearch` read these.
- `apps/desktop/src/renderer/components/OutlineSidebar.tsx`, `NoteRewrite.tsx`,
  `ResearchFolderView.tsx`, and the `FolderGrid` and `FolderBox` components in
  `ResearchWindow.tsx`. The `folder:` pane is handled in `Satellite.tsx`,
  `panes.ts` and `main/windows.ts`.
- Tests: `note-rewrite.test.ts` (domain) and `outline-sidebar.test.tsx`
  (desktop).

## 9. Sorting notes in the Outliner, and working them in

From Ken, looking at the Outliner's research shelf:

> You need to be able to collapse each individual chapter, section,
> subsection and note. Also, the left research screen is not really useful,
> because you have all these general notes that you can't really read, and
> they're going to be dropped into the categories in the outline… when they're
> dropped into something it needs to go from there into an archive… when you
> select the outline section… it's going to show up in that left menu. When you
> click on one of the sections or subsections that has those notes in it, you
> double-click it. It'll open up in that split screen… you can see the original
> note, and when you clean it up and rewrite it, then you add it, and it'll add
> as a subsection or a note in the outliner.

**The shelf lists what is not sorted yet** (`unsortedNotes`): notes on the
shelf that are not archived and not filed anywhere that still exists. Each note
is readable, with its title and the first lines of its words, and the shelf is
wider in the Outliner. A folder with nothing unsorted in it is not drawn.

**Dropping a note on a row sorts it there.** `fileNoteUnder` files the note
under that row, and no row is made. The note leaves the unsorted list, and the
row it was dropped on becomes the chosen row.

**The chosen row lists its notes** (`notesToProcess`) in a box at the top of
the shelf, *In 1.2 The Truth*. Double-clicking one opens the rewrite screen
from §7, with the original on the left and the rewrite on the right. The
screen offers **Add as subsection** (the level below the row: a section under
a chapter, a subsection under a section) and **Add as note**.
`addNoteToOutline` adds the row under the row the note was sorted into,
titled with the note's title and carrying the rewrite as its words. It then
**archives** the note. An archived note is out of the shelf, out of the
row's list and out of Research's outline folders, and it stays under *Put
away*. **Place on the track** is still offered beside these buttons.

**Every row folds.** A row now shows its own words under it, up to four lines.
The fold arrow, now larger and coloured, is on every row that has rows under
it or words of its own. Folding a row hides both.

Tests: `note-rewrite.test.ts` covers sorting, adding and archiving. The flow
was driven in the preview: drop a note on *Multiplication*, then double-click
it under *In 1.1 Multiplication*, rewrite it, press **Add as subsection**,
and fold the new row.

**Only what is sorted, since 11 November.** From Ken: *the notes that are
divided up into the subsections and sections of the outline are the only
things that should show up when you pick a section or subsection … nothing
from the research area should show up in the outline area except for what has
already been sorted.* The Outliner's Research column no longer lists the
unsorted notes, the search, or the Phone and Board tabs:

- with no row chosen it says to choose a section or subsection (or, where
  nothing is sorted yet, that sorting is done in Research);
- with a row chosen it lists only the notes sorted into it, each boxed, to
  double-click, rewrite and add as above.

Sorting itself is done in the Research window, on the outline beside the
notes (§7). The Sculptor's column keeps the full shelf, its search and its
tabs.

## 10. Sorted, worked in, used — and importing notes

From Ken:

> When you drag a note, say the one in the General folder, under section 1.4,
> it needs to disappear into an archive folder. And be a different colour in
> the outliner because it hasn't been officially converted into manuscript
> text yet… maybe it'll be yellow… once the research note has been moved into
> the outline, that will be considered used. And if the node is still yellow,
> then you know the text isn't in the manuscript yet.

> From the research screen there needs to be an import button so you can
> import a group of notes or a single note, and it'll go into the Imported
> folder until you sort it… it will still log it as not yet used… so you can
> compare how many notes you had and how many are used in the book.

**Three readings in `selectors.ts`, nothing stored.**

- `noteSorted`: the note is filed under a chapter, section or outline row
  that still exists. A sorted note **leaves its folder**: folder lists and
  folder counts drop it. It waits in a new view, **Sorted into the outline**,
  until it is used.
- `noteWorkedIn`: the note was rewritten and added to the outline.
  `addNoteToOutline` now marks it used as well as archiving it.
- `noteUsed`: worked in, or on the track. This is what **Used in the book**
  and **Not yet used** count, so the two figures compare against the whole.
  A worked-in note is under *Used in the book*, not *Put away*.

**Yellow means "not in the manuscript yet."**

- **In Research's outline column**, a note sorted into a row is yellow. Once
  it is used it carries the red ✕.
- **In the Outliner**, a row with words of its own that are not in the
  manuscript has a yellow dot. That is either a row still in the outline only
  (a note worked in), or a subsection in the track whose own subsection text
  is empty. The full set of dots: red is not in the track, yellow is in it
  with its words not written yet, green is in the book.
- **On a book, a subsection put on the track takes its words with it.** The
  row's words become its text, a paragraph each, so a note worked in and then
  added to the track reaches the manuscript and turns green.

**Import notes…** in the Research header picks one file or many (text,
Markdown, Word). Each file becomes a note, and a Word document is split at its
own headings. They are brought in through the existing importer
(`importFiles`, which keeps a record of each import) into **Imported**, as
not yet used, and the room opens on that folder. From there they sort exactly
as phone notes do.

## 11. The table of contents leaves Research

From Ken: *in the research section there is a table of contents, and that
should show the chapters, but it's showing a bunch of notes that need to be
used or not used… I don't even know if that's necessary because you have it
in the Outliner. So maybe we can just remove that.*

The **Table of contents** entry is gone from Research's side menu. The
chapters and sections are the Outliner's. Sorting notes into them is done in
the outline column beside the notes (§7) and on the Outliner's own shelf
(§9). `ContentsPanel` and `contentsShelf` stay in the code: the shelf still
answers *where in the book a note belongs*, and the chapter page is still
reached from **File ▸ Chapter page…**.

## Folding the outline sidebar (November 2026)

From Ken: *I want to be able to collapse the sections and subsections and
chapters just to make it easy.* Folding a chapter in Research's outline
sidebar now hides its sections and subsections too, not only its notes; each
folder that holds anything shows ▸ or ▾; and **Collapse all** and **Expand
all** sit beside the heading.

**The same folds as the Outliner** (from Ken, 11 November: *I need the
ability to collapse the outline in the research section, same functionality
as in the outline page*). A folder that is a row of the outline now folds by
the row's own `collapsed` (`folderFolded`, `foldFolders`), so:

- folding a chapter in Research folds it in the Outliner, and the other way
  round;
- the fold is kept with the project, so Research opens folded as it was left;
- a folded folder shows how many folders it hides, as an Outliner row does.

A part of the book the outline has no row for keeps its fold in the column,
for the session, as before.

**Back to the notes** (from Ken, 11 November: *if you have a note that
you've dropped into a category in the outline, you need to be able to pull
that back into the general notes screen so you can move it to another
section*). A filed note comes back out (`unfileNote`: its place cleared, its
shelf folder untouched) three ways:

- **↩** beside it in the outline column;
- **↩ Back to notes** under the chosen note in the *Filed here* pane;
- dragged from the outline onto the notes list (it outlines in gold to take
  it), or onto a shelf folder, which also moves it there.

It is then a note on its shelf again, chosen, ready to drag onto another part.

## The title is retyped where the note opens (November 2026)

From Ken: *when you open up a note in the research section, it needs to allow
you to retype and edit the title of it also, because a lot of times it's
dictated in and it's wrong, or misspelled.* The rewrite window a double-click
opens now carries the title as a field at its head, saved as typed and
spell-checked like every other field (right-click for suggestions). The detail
panel beside the list already had one.

## Notes dropped on a part of the outline, opened from it

From Ken, 7 November: *in the research section, when you drop a note under a
section, you open that chapter, section, scene, and it has another
right-hand menu list of those notes that were dropped in. And you
double-click those, and that's where you can rewrite it, and then you can
add it as a beat.*

- **The arrow folds; the name opens.** Each folder in Research's outline
  column is now two controls: the ▾ that folds it (*Fold …* / *Unfold …*),
  and the name, *Open …*, which lists the notes dropped there in the
  detail pane (`FolderNotes` in `ResearchWindow.tsx`). The open folder's
  name is underlined.
- **The list.** It shows each note's title, the start of its words, and
  whether it is used. A click chooses a note; a double-click, or **Rewrite
  and add as a beat…**, opens the rewrite screen. The list is read fresh, so
  a note added or used shows at once.
- **Add as beat.** Opened from there, the rewrite screen's place button
  reads *Add as beat in 1.2 The cemetery*, in the format's own word for a
  beat (`placeLabel` on `NoteRewrite`). It does what *Place on the track*
  always did: `placeNoteOnTrack` puts the rewrite in as a new beat in the
  part the note is filed under, adding that part to the track first if it
  is still only in the outline, and marks the note used.
- Two new shots (`research-filed`, `research-filed-rewrite`). The *Night of
  the Living Dead* demo has two notes filed under *The cemetery*. The
  Research guide has a section on it.

## Notes beside a scene and beside a beat

From Ken, 7 November: *anything beneath that will be in a right hand menu
with the beat or subsection writing screen. Menu can be collapsed; it will
hold any notes for that element including the notes from VC Writer Notes
that have been sorted into that section. The section/scene dialogue box has
the same right hand menu … when you open the note screen you can drop that
in as a subsection/beat. The notes will have a red element showing they have
not been used … hidden with a check box … in the writing screen the rewrite
text will be added at the location of the cursor but still be a block that
can be dragged, and in the corner a button that says "place text" — that will
turn the note green. If the box is unchecked all the notes reappear but at
the bottom of the list.*

- **`ElementNotes`** is one panel used in two places: the scene/section box
  (`SceneDialog`) and the beat/subsection writing screen (`BeatWriter`).
  - It lists the notes filed to that part: `notesForSection` (dropped on the
    section, or on the outline row it came from) and `notesForBeat` (dropped
    on the beat's outline row). Notes sorted there from VC Writer Notes are
    research notes by then, so they come in the same way.
  - Each note has a dot: red while unused, green once used.
  - **Hide used notes**, ticked by default, takes the used ones away.
    Unticked, they return at the foot of the list.
  - The panel folds to a narrow strip that keeps a count of unused notes.
  - Both choices are kept in the browser.
  - In a beat's screen it also lists the outline rows beneath that beat
    (`rowsBeneathBeat`): anything deeper than a beat, written there rather
    than placed on the track. It also includes the scene's own notes after
    the beat's.
- **In the scene box**, double-clicking a note opens the rewrite screen with
  *Add as beat in <scene>*, the format's own word. It goes in as a new beat
  there (`placeNoteOnTrack`).
- **In the writing screen**, the rewrite screen's corner button is **Place
  text** (`onPlaceText`). `placeNoteText` puts the rewrite in as lines of its
  own just after the line the cursor was last in, or at the end, and marks
  the note used in that beat. The block arrives tinted green.
- **Lines can be moved.** The writing screen's `BeatBody` is `movable`:
  each line has a ⠿ grip in the margin, and a drop on the top or bottom half
  of another line puts it before or after. The grip of a just-placed block
  carries the whole block.
- The chapter tier was already drawn as the track's *Chapters* row above the
  scenes, each chapter's bar spanning its sections; sections are the scenes
  and subsections the beats.
- Three shots (`scene-notes`, `writer-notes`, `writer-place-text`). The
  *Night of the Living Dead* demo has three notes filed to scene 4, one
  already used. The Research and Outliner guides cover all of this.

## A chapter's notes under every subsection, the N, and Find in the outline (December 2026)

From Ken, 6 December: *the notes will be sorted into the chapters, but it
needs to be under all subsections in a list in the right-hand menu … you need
to see it under every subsection or beat*; *there also needs to be a
differentiation between the outline points and the notes … an N … if it
hasn't been used, it's yellow. Once it's used, then it turns green*; and
*right-click on a sorted note and find it in the outline quickly*.

- **Down the right of a beat or subsection** (`notesForPart`): the notes
  filed to it, then those filed to its section, then those filed to its
  chapter, each once. Whatever the filing went through — the outline row
  above, the section or chapter it became — counts. A section's box lists
  its own and its chapter's. A note that came down from above says so
  (*From the chapter*, *From the section*).
- **Sorted however the writer wants**: ↑ and ↓ beside each note move it
  before or after the one next to it on the shelf (`moveNoteBeside`), which
  is the order every list of filed notes reads in.
- **The N**: a note in Research's outline, and in the list beside a page,
  carries an N — yellow until it is used, green after — so it is never read
  as one of the outline's own rows. It replaces the red ✕ there.
- **Find in the outline**: right-click a note card that is sorted into the
  outline; the outline opens beside, every folder above the note unfolds, and
  the note is scrolled to and lit.

### The workflow, end to end (6 December)

Ken's order of work: build the chapters, sections and subsections in the
outline; drop notes onto them in Research; then write, with the notes down the
right. So:

- A subsection's list also holds the notes dropped on **its passages** (rows
  under it), each saying *From the passage …*; order is here, passage,
  section, chapter.
- A note in the list **drags onto the page**: its words go in after the line
  it lands on (into the passage, where it lands on one of the passages shown
  under the subsection), and it turns green, as Place text does.
- **Notes is easy to open**: the top-bar button is a real button with the N
  and the count, and the folded tab down the right is wide, coloured and
  arrowed.
