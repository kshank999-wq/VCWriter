# Addendum 19 — Outlining a book

*The Outliner as a book's front door: chapters, sections and subsections
worked out first, then put on the track.*

## 0. Where it came from

Ken, 17 September, after using instructional mode:

> I want the outliner to be a main feature that you can switch back and forth
> in the book view from Outliner to book view. But it starts default with the
> Outliner in that view. And you will work out your chapters and sections and
> subsections there. Then when you get that all filled out, you can highlight
> the sections, which will be like the equivalent of scenes, and the
> subsections, which will be the equivalent of beats, and you'll be able to
> transfer that to the timeline.

And, the same day: a **Delete** button in the toolbar in place of the × on
every row (*"that could too easily, if you build a section out, accidentally
delete it"*); **Add to track** for a selected section and its subsections;
a **chapter heading** above the sections; and, for the chapter page, a
**summary box** and **three templates** — the graphic at the top, the middle
or the bottom, with the title and the summary placed around it.

Just like a novel, a chapter here is *"simply a page denoting what the next
subject is, and then it'll start with content as a section."*

## 1. The audit: what already exists

More than half of it, which by now is the expected finding.

| Asked for | Already built | Where |
| --- | --- | --- |
| Transfer sections to the timeline | **Promotion.** A Scene row becomes a unit on the first track, its Beat rows the beats inside it, in their order | `outline-binding.ts`, addendum 06 §6 |
| Highlight several and send them | **Multi-select** with Cmd and Shift, and a strip that sends every scene among the chosen rows | addendum 06 stage 8 |
| Sections and subsections | The noun table already says *Section* and *Subsection* on a book, and the Outliner's kinds are the format's | `formats.ts`, addendum 16 §15 |
| A chapter above them | **Story markers**, kind `chapter`, which sit above units on the story order and already carry the chapter page, drive the contents page and paginate | `entities/structure.ts`, addendum 02 §12 |
| Numbers that follow the structure | `numbering.ts` counts sections and subsections in story order and stores nothing | addendum 16 §15 |
| A chapter page | *File ▸ Chapter page…*, a dialog whose sheet is the same `ChapterLeaf` the preview draws, and `chapterStyleVars` as the one thing deciding what the CSS custom properties mean | addendum 02 §12a |
| Graphics on it | A **graphics library**, from which a figure in the manuscript reads its number and its height | addendum 16 stage 2 |

So the third level is not a new table. It is the ninth time this project has
found the general mechanism already built and merely narrow in vocabulary: a
`chapter` marker *is* a chapter, and what was missing was a row in the
Outliner that knows it.

What is genuinely new: a chapter row and what promoting one means; numbering
three deep; the Outliner as a **page** a book opens on rather than a room
reached from a menu; delete and promotion moved to the toolbar and acting on
the selection; and three things on the chapter page — a summary, a template,
and a graphic that comes from the library.

## 2. A chapter is a page, not a container

**The sentence that shapes the whole addendum**, and it is Ken's: a chapter
*announces the subject, and the writing begins at the first section.* Nothing
is written *in* a chapter. Which is exactly what a story marker already is — a
leaf between units that carries no manuscript text — so a chapter in the
manuscript is a **marker of kind `chapter` on the first section under it**,
and the chapter page creator works on a book unchanged.

In the Outliner, a **Chapter** row is offered on a book, at the top level only:
it is the one kind that cannot hang under anything, because a chapter inside a
section is not a thing a book can print. Sections go under it, subsections
under those. Notes and Ideas go anywhere, as they always have.

**Promoting a chapter** promotes the sections beneath it — each a unit, each
with its subsections as beats, in their order — and then places the marker on
the first of them, with the chapter's title, and binds the row to the marker
(`boundMarkerId`, the third binding beside `boundUnitId` and `boundBeatId`).
From then on the two are one thing: rename either and both change, which is
the promotion contract of addendum 06 §1 kept for a third kind.

Three consequences, all of them the existing rules pointed at a chapter:

- **A chapter with no section under it cannot be promoted.** A marker has to
  start *on* a unit, and there is none. The refusal says so in a sentence —
  *a chapter starts on a section, and this one has none yet* — rather than
  making an empty section to hang it on, which would be inventing writing.
- **Unpromoting leaves both**, marker and row, no longer joined: the same as a
  scene. Deleting a promoted chapter row offers to unbind and never removes the
  marker, because the writing is never what a delete in the Outliner is
  allowed to cost (addendum 06 §10).
- **Moving a section between chapters after promotion** is the out-of-step case
  the Outliner already names in a sentence with one button beside it. It is
  not made to reorder the book behind the writer's back.

## 3. Add to track is promotion

Ken's words for the button are **Add to track**, and it is the existing
promotion with its name changed: a section becomes a unit on the **first
track** — which is what `promoteOne` has always done — and its subsections the
beats inside it. It goes into the Book at the same moment, the unit being one
thing seen from two places, and the button's tooltip says so.

The label is **Add to track on every format**, not only on a book. It is the
same button, it does the same thing, and a lane became a track in every module
yesterday for the same reason — one word for one thing. *Send to Script* is
retired.

**It acts on the selection, from the toolbar.** Today a single row is promoted
from its panel and several from a strip that appears only when there are
several; Ken's ask — *highlight the sections, click Add to track* — is one
gesture whether one row is chosen or nine. So Add to track joins the toolbar
and acts on whatever is selected, one row or many. A selected section brings
its subsections, as promotion always has. The bulk strip keeps what is only
sensible for several rows at once — marking, moving in and out — and loses the
two actions that now live above it.

## 4. Delete is deliberate

**The × comes off every row.** Ken's reason is the whole reason: a row being
built out is a row being clicked around, and a delete a pixel from the fold
handle is one a writer will hit. So there is a **Delete** in the toolbar, it
acts on the selection, and it is the only way to take a row out. The Delete
and Backspace keys do nothing to a row — a hand resting on the keyboard is the
same accident by another route.

This applies to the Outliner **on every format**. The accident is the same
whether the row is a section or a scene, and the Outliner is one component; a
delete affordance that differed by format would be the fork the noun table
exists to prevent.

What it asks before acting, all of it existing behaviour reached by a new
button:

- A selection with rows under it says how many go with it — *this takes six
  rows with it* — before anything goes, which is `whatGoesWith` from the
  Sculptor's × pointed at a tree.
- A promoted row offers to unbind rather than delete, as §10 of addendum 06
  has always required.
- Removing several gathers the subtrees first and removes them together
  (stage 8's rule), so a selection holding both a row and something under it
  cannot go looking for a row that is already gone.

## 5. The book opens on its outline

**On a book, the workspace opens showing the Outliner.** Not the Write page:
a textbook is planned before it is written, and the plan is the numbering, the
contents page and the shape of the whole thing. So on a book the Outliner is a
**page on the bar** — *Outline*, before *Write* — rather than a room reached
from the Window menu, and it is the page a book opens on. Choosing *Write*
shows the Book; choosing *Outline* comes back; the Outliner's own × means *to
the Book*. Switching back and forth is what Ken asked for, and two tabs is
what switching back and forth is.

It is the same component. The Editors are the precedent: a page rather than
an overlay, which can still go to a second monitor, marked ⧉ on the bar while
it is away (addendum 02 §8). The Outliner on a book does the same, so a
writer with two screens keeps the outline on one and the Book on the other,
and the page bar says where it went.

On every other format nothing changes: the Outliner is a room, reached from
*Window ▸ Outliner*, and the application opens on the writing as it always has.
The difference is where the component is mounted, not what it is.

The *Write* tab keeps its name on a book. The page beneath it already calls
itself the Book (`manuscript` in the noun table), and renaming the tab is a
one-line change if it turns out to matter; the decision worth making was
which page comes first.

## 6. Three levels, and how they number

**Chapter, Section, Subsection** — the marker, the unit, the beat. On a book
the numbering reads all three: chapter **1**, its sections **1.1**, **1.2**,
their subsections **1.1.1**, **1.1.2**. Still nothing stored, still nowhere to
type a number: the chapter's figure is counted from where its marker falls in
the story order, exactly as a section's has been, so dragging chapter four
above chapter two renumbers everything under both with nothing run.

`structureNumbers` grows a third map, chapters by marker id, and `outlineNumbers`
walks the same three levels through the tree so the Outliner shows the number
each row would print. `describeNumbering` says all of it in words.

Two rules, both the note rule of addendum 16 §15 pointed one level up:

- **A book with no chapters numbers as it does today** — 1, 1.1, 1.2. An
  existing project changes nothing by this addendum; the third level appears
  when the first chapter does.
- **A section before the first chapter carries no number.** It is a section of
  no chapter, with no path to the front of the book, and inventing one would
  collide with the sections that have. The Outliner says so beside the row, the
  same way it explains an unnumbered note.

The contents page reads the same numbers and lists the sections under each
chapter as an indent, `1.2 Lenses` with the page it opens on. (The first draft
of this section said the contents page already did this; it listed the
chapter markers and nothing under them, and stage 2 built the rest.) The
index needs no rule of its own.

## 7. The chapter page for a book

Three things join the chapter page, and one rule decides where each lives.
The rule is addendum 02 §12a's: **the look belongs to the book and the words
belong to the chapter**, because a reader who turns to chapter nine and finds
it laid out differently has found a mistake rather than a design.

**The summary.** A box for *what this chapter covers*, on the chapter — words,
so it is the chapter's. It is **not the epigraph** it sits near: an epigraph is
a quotation set in the display face, and a summary is prose about the chapter
set in the reading face at a reading size. A different field with a different
type treatment, not a rename.

**Full-page art** (from Ken, 21 September: *an option to add a full page
graphic so you can import artwork for that particular chapter page, instead
of just a graphic at the top or the bottom — call it import full page art;
you create the page as an art piece and bring it in and it fits the entire
page*). A fourth template, `full_page`: the picture **is** the page, edge to
edge past the margins to the trim, and **nothing is set over it** — the
number and the name are whatever the art carries, which is what making the
page as a piece of art means. **Import full page art…** in the chapter-page
dialog (and on the timeline's marker) reads the file and, in the same act,
makes this chapter's template *full-page art*: a picture that is the page
and then having to say so is two steps for one decision. On a book the art
joins the library, where every picture lives, and the page holds its id;
on a novel it is the page's own illustration at the full width. The
template with no picture yet draws as the middle one rather than as an
empty page (`isFullPageArt` asks for both), so choosing it first leaves a
page that still reads. The print, the Layout room's page and the fixed-layout
eBook all draw it as the whole page; the reflowable eBook, having no page
to fill, puts the art first at the width of the screen with the heading
after it, for the reader who cannot see the art.

**The three templates.** Graphic at the top, in the middle or at the bottom,
the title and the summary placed around it. Where the graphic sits is layout,
so the template is a **book setting** — set once, every chapter page follows
it — with a **per-chapter override that defaults to *use the book's***. That
is the same shape as `minimumSetups` on a setup record, where zero means *use
the default*: a pattern already in the codebase, so a writer who wants one
chapter's opening picture at the foot can have it without every other chapter
following. The dialog shows the three as tiles, and the sheet beside them is
the same `ChapterLeaf` the preview draws, so what is chosen is what prints.

**The graphic from the library.** A book has a graphics library, and a figure
in the manuscript already reads its number and its height from it. The chapter
page's picture comes from the same place on a book, so replacing a diagram in
the library replaces it on the chapter page too, and there is one answer to
*where are my graphics*. The existing data-URL illustration stays for a
novel's device and for pages already made; on a book the picker offers the
library.

`chapterStyleVars` stays the one thing that decides what the CSS custom
properties mean: the template adds to what it emits and changes nothing about
where the meaning lives. The summary, the template choice and the asset ride
inside the marker's page, which is one JSON column, so **no migration** for
this section; the one migration in the addendum is §2's `bound_marker_id`.

**A suggested summary** is the last stage and deliberately the last: the
learning-aid generator of addendum 16 already writes a summary from a
section's content, and a chapter's overview is the same reading pointed one
level up, over the sections beneath the marker. It goes through the same
route, with the same rule — the request has no field for the author's words,
and what comes back is offered, never written where the writer's words live.

## 8. What it must never do

- **Never delete from a row.** No ×, no Delete key, no Backspace. The toolbar,
  on the selection, or nothing.
- **Never make a section to hang a chapter on.** An empty chapter is refused
  with a sentence, not padded.
- **Never number a section that has no chapter above it** in a book that has
  chapters. Blank, and said why.
- **Never reorder the Book behind the writer's back.** A section moved between
  chapters in the outline is a sentence and one button, as it is for scenes.
- **Never store a number.** Chapter, section and subsection are all counted.
- **Never fork the Outliner by format.** One component; what differs is which
  kinds it offers (the noun table's business) and where it is mounted.
- **Never let regeneration reach the summary the writer typed.** The suggestion
  is offered beside it and accepted deliberately, addendum 16 §10's rule.

## 9. Build order

Each stage lands green on its own and is verified by driving the real
renderer, because every visual stage in this project has had a fault the tests
did not see.

- **Stage 0 — Delete and Add to track, on the toolbar, on the selection.** The
  × comes off the row; Delete and Add to track join the toolbar; both act on
  one row or many; *Send to Script* is retired. Every format. No domain
  change.
- **Stage 1 — the Chapter row.** `chapter` joins the kinds a book's Outliner
  offers, top level only, with a mark of its own. `boundMarkerId` on the item
  and migration 0052's `bound_marker_id`. Promoting a chapter: its sections,
  then the marker on the first, then the binding. Two-way rename. The empty
  chapter refused. Out-of-step reaches chapters.
- **Stage 2 — three-level numbering.** `structureNumbers` and `outlineNumbers`
  count chapters; the unnumbered-before-the-first-chapter rule;
  `describeNumbering`; the contents page's third level.
- **Stage 3 — the book opens on its outline.** `'outline'` joins the views,
  offered on a book, first after Home; the Outliner mounts as that page and
  can pop out with the ⧉ marking. Other formats untouched.
- **Stage 4 — the chapter page for a book.** `summary`, `template` and
  `assetId` on the page; `template` on the book's style; the three tiles and
  the summary box in the dialog; the library picker on a book; the printed
  page and the preview both from `ChapterLeaf`.
- **Stage 5 — a suggested summary.** The learning-aid route reading the
  sections beneath a marker; offered beside the box, accepted deliberately.

## 10. Acceptance

- A new book opens on the Outliner. *Write* shows the Book; *Outline* comes
  back; the × on the Outliner goes to the Book.
- The Outliner on a book offers Chapter, Section, Subsection, Note, Idea, and
  nothing else. Chapter is refused anywhere but the top level.
- No row has a ×. Delete in the toolbar removes the selection and says what
  goes with it first; a promoted row is offered unbinding instead.
- Selecting a section and pressing Add to track puts it on the first track and
  in the Book with its subsections in order; selecting three does the same for
  three; a row already there is left alone.
- Promoting a chapter with two sections makes two units and one marker on the
  first, titled as the chapter; renaming the row renames the marker and back.
  A chapter with nothing under it is refused with the sentence.
- Chapter 2's first section reads 2.1 and its second subsection 2.1.2 on the
  row, on the Book and in the contents; dragging chapter 2 above chapter 1
  swaps every number with nothing run.
- A book with no chapters numbers 1, 1.1 as before. A section above the first
  chapter shows no number and the reason.
- The chapter page dialog on a book shows three template tiles and a summary
  box; the book's template applies to every chapter page and one chapter can
  differ; the picture is chosen from the library and follows a replacement.
- The printed chapter page and the preview are the same leaf.
- *Suggest a summary* is absent when it cannot be had, present and refusing on
  a chapter with nothing written beneath it, and never touches a summary the
  writer typed.
- On a screenplay nothing in this addendum is visible except the toolbar
  Delete and the Add to track label.

## 11. Names

**Chapter, Section, Subsection** on a book; the noun table is the one place
they are spelled. **Track**, since yesterday, in every module. **Add to
track**, the button, every format. **Delete**, the button, every format.
**Outline**, the page a book opens on. **Summary**, the box, which is not the
epigraph. **Template**, the three, on the book with a per-chapter override.

## 12. What is built

This section is filled in a stage at a time, in the order of §9, each entry
saying what the stage does and what building it found.

### Stage 0 — Delete and Add to track, on the toolbar, on the selection

**What it does.** The × is gone from every row on every format. The toolbar
carries two more buttons after the kinds: **Add to track**, lit when any
chosen row could be promoted and running `promoteRow` over the selection so
one row and nine are the same gesture; and **Delete**, lit when anything is
chosen and never acting at once. Delete opens an ask that says what would go
before anything does: `whatGoesWithRows` in `outline.ts` gathers the chosen
rows and everything under them (a subtree chosen twice is counted once),
`rowsRemovalQuestion` writes the question — *Delete "Light"? It takes 4 rows
under it too.* — and `rowsRemovalComfort` adds the one sentence a promoted row
earns: *One of them is already in the book; what it stands for stays there.*
The buttons are **Keep it**, **Just unbind it** (offered only when something in
the selection is promoted, running `unpromoteRow` so the book keeps what the
row stood for), and **Delete all N**. The keys do nothing to a row; the bulk
strip keeps Mark, Move in, Move out and Done and loses Send to Script and
Remove, both of which are the toolbar's now. The panel's button reads *Add to
track* as well, since two names for one act is one too many. §4's refusal to
delete promoted work silently is the whole of the domain change; the rest is
the screen.

**What building it found.** Three §6c survivors, all in the Outliner's panel
and row: *in the script*, *Take it out of the script* and *while the scene is
written* were literal words on a book, and now read the noun table — *in the
book*, *Take it out of the book*, *while the section is written*. The
promoted badge's title said *This is in the script* the same way. And the
tally under the toolbar said *1 rows*, a plural nobody had pluralised. Driving
the real renderer showed the ask dialog at the size the Sculptor's card ask
draws at, which is the right size, so it borrows those two classes rather than
growing its own.

### Stage 1 — the Chapter row and its marker

**What it does.** `chapter` joins `OUTLINE_KINDS`, and a book's Outliner
offers **+ Chapter** first on the toolbar, a ruled heading in the display
face above its sections. It is the one kind whose place is fixed: `mayHang`
in `outline.ts` refuses a chapter under anything — `addItem` returns nothing,
`moveItem` and Tab leave it where it is, and retyping a nested row into a
chapter keeps the rest of the patch and drops the kind, while the panel's
type list simply does not offer it there. Return on a chapter makes a
**section under it** (`nextAfter`, the scene's own rule pointed one level
up), and **+ Section** from inside a chapter stays inside it, after the
section the writer is in.

Promotion is §2 made real. `boundMarkerId` is the third binding on the row
(migration 0052, one nullable column with the marker's `on delete set null`),
and `promoteChapter` in `outline-binding.ts` promotes the sections beneath,
each with its subsections, then `addMarker` of kind `chapter` on the first of
them with the row's title, and binds. `canPromote` refuses an empty chapter
with the sentence — *a chapter starts on a section, and this one has none
yet* — and makes nothing, no marker and no section invented to hang one on.
The rename is two-way through `planning.ts`: `BindingTarget` gained
`{ markerId }`, so `updateItem` retitles the marker and `updateMarker` (the
marker dialog, the chapter page dialog, the timeline) retitles the row.
Letting go is the same shape as a scene's: `removeMarker` unbinds the row,
`removeUnit` re-anchors the marker to the next section and the row stays
bound, and only when the last section goes does the marker go and the row
return to a plan. `unpromoteRow` leaves the marker, for §10's reason.

**What a chapter covers is read, never stored**: `divisionSpan` walks the
story order from the marker's unit to the next chapter marker's, so a section
dragged into the stretch is in the chapter with nothing run. That reading is
what places things. `indexAmong` now takes *where a sibling stands* as a
first-and-last rather than one position, so a second chapter lands after the
**whole** of the first rather than between its first section and its second,
and a section promoted on its own beside chapters lands after the last unit
of the chapter above it. Out-of-step reaches chapters the same way — two
chapters compare by their first units — and **Move the chapter to match**
moves the whole span as a block, each unit placed after the one before it
from the live order, because a chapter is a page and its sections are what
it is: moving the page alone would put the heading of chapter three over the
sections of chapter two.

**What building it found.** Two things outside the stage. `removeTrack`
never let the plans go — a row bound to a scene that left with its track
kept claiming to be real — so it calls `unbindRemovedFromPlans` as
`removeUnit` always has, and both now name the markers re-anchoring dropped.
Two §6c survivors: the promotion panel's out-of-step sentence still said *in
the script it comes* on a book, and the Book view's empty unit said *Nothing
in this chapter is in the script* — the unit's *kind* rather than its noun,
and the wrong manuscript — which the promoted chapter's leaf drew in the
first screenshot; both read the noun table now. In the renderer,
Return read the selection from the render that made the handler, which on a
row made a moment earlier was one render stale, so the section landed at the
top; a row's Return now names its own row (`fromId`), the row the caret is in
being the fact.

### Stage 2 — three levels, and how they number

**What it does.** `structureNumbers` grows a third map, `chapters`, keyed by
marker id, and once a book has a chapter marker its units number `1.1`,
`1.2`, `2.1` under the chapter whose marker fell at or before them — the same
reading `divisionSpan` makes — and their subsections `1.1.1`. A book with no
chapters numbers as it always has, so nothing changes for an existing project
until its first chapter is placed. **A unit before the first chapter carries
no number**, and nothing under it does either. `numberOfChapter` reads one.
`outlineNumbers` walks the same three levels through the tree, and at the top
level reads the manuscript's rule: a section beside a chapter row rather than
under it belongs to the last chapter above it, and before the first chapter it
has no number. `whyUnnumbered` is the sentence the panel puts under such a
row's title — *No number: it comes before the first chapter, so it is a
section of no chapter* — because a number that is simply missing looks like a
fault. `describeNumbering` says all three levels and that rule in words, under
*File ▸ Page setup ▸ Numbering*.

**The contents page lists the third level**, which is the part §6 got wrong:
it said the contents already drew it, and it did not — a contents entry was a
chapter marker and nothing under it. `ContentsEntry` carries `sections` now,
each `1.2 Lenses` with the page it opens on, read from `structureNumbers` so
the list and the page cannot disagree, and both the print stylesheet and the
preview's leaf draw them indented under the chapter. A novel's entries carry
none, a novel numbering nothing inside a chapter.

**What building it found.** Two faults in the contents reading, both from a
book still being planned. Which chapter a section fell in was first read by
counting the lines that went in ahead of it, and every section with no prose
yet counts the same number of lines, so all of them landed under the last
chapter — it is read from the story order now. And an empty section was
pointed at the page of the *next* section's first line, which on a book with
chapter leaves put *1.2 Lenses* on page 15 under a chapter 2 that opened on
14: a section with nothing in it stands where the chapter's flow stands, on
the page the line before it fell on, or the chapter's own page when it is the
first thing in the chapter. And one more §6c survivor, on the Preview page:
its scope tab said *This scene* on a book, the one word beside *Whole book*
that had never been read from the table.

### Stage 3 — the book opens on its outline

**What it does.** `'outline'` joins the page bar's views, between *Home* and
*Write*, and on a book it is the page the workspace opens on: `App` sets the
view when a project is opened, keyed on the project's id rather than the file,
so switching pages afterwards is the writer's and only opening another
project decides again — a screenplay opened next lands on *Write* as it
always has. The page is `OutlinerWindow` with `page` set: the same component
the rooms use, mounted inside the main area with the page bar still under it
(`.outliner.as-page` is `position: relative` where the room is `fixed; inset:
0`), its × titled *To the Book* and going there, its ⧉ sending it to the other
monitor and the bar marking *Outline* away, as it marks *Editors*. On a
book the title bar's *Outliner* and *Window ▸ Outliner* go to the page rather
than laying a room over it, so there is one Outliner and not two. On every
other format nothing changes: `PageBar` takes `hidden`, the page is left off
the bar rather than greyed, and the Outliner stays a room.

**What building it found.** Nothing in the code; the drive of the real
renderer confirmed each step of §10's first line — a new book opens on the
Outliner, *Write* shows the Book, *Outline* comes back, the × goes to the
Book — and that a screenplay's bar carries no *Outline* and its Outliner
still opens as a room.

### Stage 4 — the chapter page for a book

**What it does.** Three fields join the page a marker carries, and none of
them needed a migration, the page being one JSON column. **`summary`** is
prose about what the chapter covers, a box of its own on a book under the
epigraph's, and it prints in the **reading face** whatever the heading wears:
`chapterStyleVars` emits `--chapter-summary-face` as the manuscript's stack,
and the summary's size and weight are a fourth line of the book's style.
**`template`** is where the graphic sits — `graphic_top`, `graphic_middle`,
`graphic_bottom` — and it is a **book setting with a per-chapter override
that defaults to `book`**, `minimumSetups`' shape: the dialog shows the
three as tiles under *How every chapter page is set*, one chapter can differ
through a select that names the book's as its first choice, and a line says
so when one does. The book's default is *middle*, because that is the order
every page made before there was a choice has always drawn — heading, device,
lines under it — so a novel that never chooses looks exactly as it did.
**`assetId`** points at the graphics library, so on a book the picture is
chosen from the library rather than pasted in, one place holds the pictures,
and a diagram replaced there is replaced on the page; `graphicWidth` is its
own, and the data-URL illustration a novel's device has always been stays
for a novel and for pages already made.

**`chapterLeafContent` is the one function** that resolves what the marker
alone cannot — the template that may be the book's, the picture that may be
the library's — and the print, the preview, the marker dialog's sheet and
the chapter page dialog's sheet all read it, for the reason `chapterStyleVars`
is one function: a writer looking at two answers to *what will it look like*
has no way to tell which one the book will use. A library picture that has
gone draws nothing rather than a broken plate.

**What building it found.** A test that checked the order the printed page
put its parts in read the whole document and measured the stylesheet, which
names every class before the page does; the domain's render is right and the
test now reads from the page. Driving the renderer with a fixture written
before the field existed crashed the dialog on a page with no `template` at
all — the desktop parses every file on open, so a real project cannot arrive
that way, but `templateOf` now reads a missing value as *the book's*, the one
answer that cannot be wrong. Otherwise the audit paid a tenth time: the leaf,
its typography, the library and the print stack all existed, and the stage
was three fields and one resolving function.

### Stage 5 — a suggested summary

**What it does.** `packages/domain/src/chapter-summary.ts`, and no route of
its own: the learning-aid route of addendum 16 §6b already writes a summary
from a section's words, and a chapter's overview is **the same reading
pointed one level up**. `chapterTextFor` gathers the words of every section
the chapter covers — `divisionSpan`'s reading of the markers, so a section
dragged into the chapter is read and one dragged out is not — each under its
title, the chapter page's own words and the next chapter left out, and cut
at the route's cap on a paragraph boundary with `chapterTextIsCut` saying so.
The dialog sends that as `sectionText` with kind `summary`, through the same
bridge and the same rate-limit bucket, and **the request has no field for
the author's words**. What comes back is recorded with `offerSummary`, which
writes `suggestedSummary` and nothing else; `acceptSummary` is the one act
that moves it into `summary` and it hands back what it replaced, so the
dialog offers *Put it back*; `discardSummary` throws it away. Addendum 16
§10's third rule, kept the same way — two fields, regeneration writing to
one of them. The button is **absent** where the account cannot have one and
the reason is said once at the foot; it is **present and refusing** on a
chapter with nothing under it, `summaryRefusal` being the one reason that is
the chapter's own. The model call has still never been run live, as the
learning aids' has not.

**What building it found.** Nothing new: the route, the bridge on both
hosts, the availability check and the offer-accept-undo shape all existed on
the learning aids, and the stage was one reading, four small functions and
the dialog's use of them. §9's build order is complete, and §12 with it.

## §10 — How the rows are named, and one row shape

From Ken, in one message:

> In the outliner, I want the sections and subsections along with the chapters
> to be in title case, or sentence case, you can choose between in a setting.
>
> The outliner formatting is a bit strange. If you hit chapter, it should drop
> a chapter in. And then when you drop a section, it'll drop a section under
> that chapter. But sometimes it puts a box around it. Sometimes it forces
> capitalization. Sometimes it does both. Please check to make sure it's
> consistent.

The placement he describes is right and was right: a Chapter goes to the top
and a Section lands under the chapter the writer is in (§2). The *but* is
about the look, and measuring it on a textbook of five rows gave four kinds
with four treatments and no rule anybody could state:

| row | box | case |
| --- | --- | --- |
| Chapter | **none** — a gold rule under it instead | **UPPERCASE** |
| Section | box, gold border | **UPPERCASE** |
| Subsection | box, grey border, filled | as typed |
| Note, Idea | box, grey border, **unfilled** | as typed |

So: capitals only, both, box only, box only drawn differently. He is right,
and it is exactly *sometimes a box, sometimes capitals, sometimes both*.

### The fault under it

The capitals were `text-transform` in the stylesheet, and that is worse than
untidy. **A row's name travels**: promoting a row carries its title into the
marker, the unit or the beat, and nothing downstream shouts. Measured on a
fixture, the project stored *Mathematics and its parts*, the Outliner drew
MATHEMATICS AND ITS PARTS and the chapter page printed *Mathematics and its
parts* — the outline, the timeline, the contents page and the printed page as
four answers to one name.

So the setting **casts the words rather than how they are drawn**, which is
the opposite of addendum 02 §12a and for a reason that is stated there: the
look belongs to the book and the letters are the writer's, *because a chapter
page's type is not its words*. Here the row's name **is** what travels, so a
case kept in a stylesheet is a case the book does not print.

### One row shape

**Every row is the same box and the type says what it is.** The box means
*this is where you type*, which is true of every row alike; what differs is
the face, the size and the colour — chapter 15px gold, section 13px gold,
subsection plain, note and idea muted. The chapter's missing border and the
supporting rows' third fill are both gone. Hierarchy by type, never by
whether the thing you type in has an edge.

### The setting

`outlineCase` on the project (`as_typed` by default, so no outline made
before this moves), `packages/domain/src/outline-case.ts`, and a select on
the Outliner's bar beside the filter, where the names are.

**Title case** capitalises every word but the small ones, with the first and
the last always up. **Sentence case** capitalises the first word and lowers
the rest. Two words are left exactly as typed, and both are the writer saying
something no rule can: **a word in capitals** (*NASA*, *PDF*, *I* — nothing
can tell an abbreviation from shouting, and shouting is theirs) and **a word
with a capital after its first letter** (*iPhone*, *McDonald*). A hyphenated
word is cast as a run of its own, so *state-of-the-art* reads the same rule
one level down rather than a second copy of it. **A colon starts a new title
and does not start a new sentence** — *Division: The Long Way* against
*Division: the long way* — which is the one place the two cases part, and a
chapter named with a colon is the commonest title there is.

**Choosing the case names what is already written.** A setting that reached
only rows typed afterwards would do nothing on the screen when it was
pressed, which in this room reads exactly like a setting that does not work.
It is one act, it says how many rows it would rename, and undo takes it back
in a keystroke (addendum 02 §6c).

### What driving it caught

**Sentence case lowercased *Hans Gruber*** — and would have gone on doing it.
The cast also ran when a writer left a row's box, so a surname put back by
hand would have been taken off again the moment they clicked away, every
time: a control that undoes you. No rule can tell a surname from an ordinary
word, so the answer is not a better rule but a smaller reach. `Reach` is a
pair: **choosing the case may lower, and leaving a box may only add**. A
writer asking for sentence case has asked for the capitals to come off; a
writer who merely left a row has not. Driven on the real screen — *Hans
Gruber* put back survives the blur, and a row typed afterwards reads *Open
with a worked page about Gauss*, first word up and the name untouched.

**The bar ran off the window.** It was `overflow-x: auto`, so at 1440 the
tally, *Print…*, *PDF…* and *Copy* sat past the right edge behind an overlay
scrollbar that draws nothing until the pointer is already in the strip —
addendum 25 §4g's fault on a toolbar, where what is hidden is a control
rather than a picture. It wraps now: two rows, 83px, nothing unreachable.
Adding a control to a bar that already overflowed is what made it worth
fixing here rather than later.

**What is not built**: a case per kind. One setting names every row, which is
what *make it consistent* asks for; if chapters alone should be cast, that is
one line to say and a small change.

---

## Dragging chapters, sections and subsections

From Ken: *when you drag an outline section up it won't move. If a section or
subsection has subsections below, it won't move. Subsections should move with
a section.*

**What was wrong.** A row's name is a text box. A drag that starts in a text
box selects the words instead of moving the row it sits in. The name is what a
writer grabs, so only the empty strip to the right of the name picked a row
up. Driven in the preview, a section with subsections moved correctly when
dragged from that strip, its subsections coming with it, because `moveItem`
changes only the row's own parent.

**The fix.** While the name is not being typed in, its text box is
`draggable`, so a drag that starts on the name drags the row. A click still
puts the caret in the name.

**Where it lands** is decided by `dropPlacement` (in `outline.ts`):

- **Rank.** Chapter (and heading) is above section, which is above
  subsection. Notes, ideas and other rows have no rank and land exactly where
  they are dropped.
- **Dropped on a deeper row.** A section dropped on a subsection goes after
  that subsection's section, never inside the subsection. A chapter dropped
  anywhere stays at the top level.
- **Dropped *into* a row of the same rank.** It goes after that row instead,
  so one section never hangs inside another.
- **A subsection dropped beside a section.** Just below the section's line,
  it goes to the top of that section. Just above it, it goes to the end of the
  section before.
- **Into itself.** A row cannot be put inside itself; the drop is refused.

Tests: `outline-drop.test.ts`.

## Return and Tab

From Ken: *normally if you select a chapter, section or subsection and hit
Enter it gives you another, and if you hit Tab then it moves in to section or
subsection. If there is anything below it, it will not work.*

**What was wrong.**

- **Return went one level in, at the end of the branch.** A chapter made a
  section and a section made a subsection, each added as the row's *last*
  child. On a row with anything under it, the new row appeared at the bottom
  of the branch, away from where the writer was typing.
- **Tab kept the row's kind.** It moved a row in but left it a Section, one
  level deeper. A chapter could not move in at all, because a chapter may
  only stand at the top.

**Now**, like the outline view of a word processor:

- **Return** makes another row of the same kind directly after the one being
  typed in, after everything under it (`nextAfter`).
- **Tab** moves a row in, under the row of its own level above it, and
  retypes it one level down: chapter → section → subsection.
- **Shift+Tab** moves a row out and retypes it one level up.
- **What is under it** comes along and shifts by the same number of levels, so
  a chapter moved in becomes a section and its sections become subsections.
  Ideas and notes keep their kind.
- **The levels** come from `outlineLevels(format)`: chapter, section,
  subsection on a book; scene, beat on a story; none in a document. The
  retyping is in `indentItem` and `outdentItem` (`relevel`).

Tests: `outline-drop.test.ts`, and `sections.test.tsx` for Return then Tab.

## In the track or not, Add all to track, and moves that snapped back

From Ken: *it's difficult to tell what's in the track and what's not… it needs
to be a different colour, red, and when it's in the track it turns green. You
need to be able to have Add all to track… Dragging the sections around still
doesn't work. It just snaps back… even the little arrows don't work all the
time.*

- **Every row that can go on the track carries a dot.** It is red while the
  row is a plan and green once it is in the track. Notes and ideas cannot go
  on the track and carry no dot.
- **Add all to track** (`promoteAll`) is beside Add to track and shows how
  many rows are missing.
  - It promotes every chapter, section and subsection still a plan, in the
    outline's order, each through `promoteRow`, so each lands where it
    belongs.
  - It then moves anything already in the track that has been moved in the
    outline to the outline's place (`followOutline`).
- **Why a move snapped back.** Two rows under one parent could share an order
  key, after imports, sends or syncs. Working out a key between them throws,
  and every move or arrow press near them failed whole.
  `withSpacedSiblings` now re-keys such siblings evenly, in the order they are
  drawn, before any move, add or arrow press. Ties in drawing break on the id,
  so the order is stable.
- **Dropped on the middle of a row of its own level**, a row now takes that
  row's place: above it when dragged up, below it when dragged down. Before,
  it always went *after*, so 1.2 dropped on 1.1 landed back where it was.
- **The arrows cross into the next group.** The first subsection of a section
  moves up to the end of the section above, and the last moves down to the
  top of the section below.
- **A grip (⠿) on every row** always drags the row, even while its name is
  being typed in.

Tests: `outline-drop.test.ts` covers colliding keys, taking a row's place,
crossing arrows, and Add all to track. The moves, the arrows and Add all to
track were driven in the preview on an outline whose section keys collide.

## The outline and the track, linked both ways

From Ken, after *Add all to track* left rows red: *it didn't add them all.
Also… when it's rearranged in the track, the beats need to be rearranged in
the outliner and vice versa. So they're definitely linked.*

**Why rows stayed red.** A subsection inside a subsection (1.2.4.1.1 under
1.2.4.1) has a subsection for a parent, not a section. `canPromote` asked the
row's *parent* for its unit, so these rows were refused as "its scene is still
a plan". Now a subsection belongs to **the section it stands in, however
deep** (`sectionRowOf`). Promoting a section takes every subsection under it,
at any depth (`beatRowsIn`), and each one lands in that section in reading
order.

**Linked both ways** (`outline-link.ts`). Every change in the main window and
in popped-out windows runs through `keepLinked(before, after)`.

- **The outline's shape changed** (a row moved, added or bound):
  `alignScriptToOutline` applies. Sections go in the order their rows read.
  Subsections go in reading order in their section, and one whose row now
  stands in another section moves into it. Each chapter's marker moves to
  the first of its sections.
- **Only the track changed**: `alignOutlineToScript` applies. A section's row
  moves under the chapter whose stretch of the track it now falls in.
  A subsection's row moves under the section its beat is now in. Rows are put
  in the track's order among their siblings.
- **Unlinked things stay put.** Only the slots held by linked rows, sections
  and subsections are refilled, so a section the outline does not have, or a
  note row, keeps its place.
- **Undo.** The step undoes both sides together.

Tests: `outline-link.test.ts` covers nested subsections, track follows
outline (including the chapter's start and moving a subsection between
sections) and outline follows track. Driven in the preview: *Add all to
track* on an outline with nested subsections turned every dot green, and
dragging *THE MONEY* above *Publishers* in the Outliner reordered the track,
with the chapter now starting on it.

## Return landing at the bottom, and Add all to track doing nothing

From Ken: *sometimes when you hit enter to create a section below, it pops it
down to the bottom and it's also in the wrong section category… The add all
tracks function doesn't work… I'm clicking it and it's not transferring
anything.* The preview did all of it right on a fresh book. His projects,
built up over time, held four things the fresh book did not.

- **The link ran the wrong way.** `keepLinked` first adopted any unlinked
  track item into the outline, then laid the outline out in the *track's*
  order. On Add to track the track was still in its old order, so the new or
  moved row was reshuffled: to the bottom, under the wrong parent. Now the
  side that moved leads. When the outline's shape changed, the track follows
  it first, and adoption comes after. The outline follows the track only when
  the track alone changed.
- **The starter scene was adopted.** The empty seed section every new project
  starts with was adopted as a stray top-level row, and rows were put around
  it. A seed is a unit made with the project, whose beats were made with it
  and are empty. It is no longer adopted. Once written in, it is.
- **Order keys that collide.** Imports and syncs can leave sections or beats
  sharing an order key. `orderKeyBetween` throws on equal neighbours, and one
  throw abandoned the whole Add all. Now `safeKeyBetween` never throws. `addUnit`, `addBeat`,
  `moveUnit` and `moveBeat` re-key a track or a section whose keys are not in
  strict order (`withSpacedUnits`, `withSpacedBeats`) before placing anything.
- **Rows that point at nothing.** A row whose section or beat was deleted in
  the track still read as "in the track". It showed green, was not counted,
  and Add all skipped it, so the button could be disabled with nothing
  transferred. `promoteAll` now releases such rows and places them again. The
  Outliner's dot, its count and the button read the resolved binding
  (`promotedOf`), not the stored id.

The same code serves every format with a track and an outline. Tests in
`outline-link.test.ts` cover the seed and promotion led by the outline.
`outline-drop.test.ts` covers Add all with shared keys, a row whose section
was deleted, and a screenplay transferred in order through the link.

## Tiers in colour

From Ken, 7 November: *in the outliner, I want the chapters to be a
different color than the sections — each tier has a different color, box
around it, so you can easily see what is where — and you need to be able
to collapse that in the outliner, but also in the research section.*

- **Four colours, one per tier**, used in both the Outliner and Research's
  outline column:
  - chapters: the program's gold
  - sections (a script's scenes): teal
  - subsections (beats): violet
  - notes, ideas and the rest: a quiet grey

  Each row's box takes its tier's colour: the border, a heavier left edge, a
  tinted fill, and the title in that colour for chapters and sections.
- **The box around the group.** The guide at each level takes the colour of
  the row it hangs from, through a `lineage` of ancestor kinds worked out in
  the Outliner. So a chapter's gold rail runs down beside everything inside
  it, and a section's teal rail beside its subsections. In Research, a
  folder's notes sit on a rail of its colour.
- **Folding was already in both places**: the ▾ on every row with rows or
  words under it, and Collapse all and Expand all at the top, in the Outliner
  and in Research's outline column. Nothing about it changed except that the
  colours make it easier to see what a fold hides.

## Dragging by two rules, picking several, and Tab that stays put

From Ken, 7 November: *the add all to track does not work and dragging
outline elements is still cumbersome and unpredictable — let's make some
rules: if you drag onto an element it puts it as a sub element of that
element; if you drag in between, a line shows up to show where it is in
between and drops it as the same level. That also reorders the track
beats.* Then: *when you tab, it drops it to the bottom; it needs to stay in
its position*, and *grab multiple sub-elements and drag them … shift click
different elements and it grabs multiple; every selected element needs to
highlight*.

- **Two drag rules** (`dropOutlineRow` in `outline.ts`), replacing the
  rank-guessing `dropPlacement` for rows. Each row's height is in thirds:
  - **Onto** the middle third: the row goes inside the target as its last
    child. It takes the level under the target, and everything it carries
    moves down with it. A folded target opens. The whole target row lights
    up.
  - **Between**, on the top or bottom third: the row goes beside the target
    at the target's level. A heavier gold line with a dot shows the place,
    indented to that level.
  - A row already on the track keeps its kind, as does everything under it,
    so the plan and the writing never part.
  - After every drop the track follows the outline (`alignScriptToOutline`):
    scenes reorder, beats move between scenes, and chapters start on their
    first section.
- **Several rows at once.** Shift-click (or Ctrl/Cmd-click) adds a row to
  the picked rows or takes it out. This replaces Shift's old run-of-rows.
  Picked rows show a gold ring over the tier colours. Dragging any picked
  row carries them all, top to bottom, by the same two rules. A row inside
  another picked row travels with that row. Pressing on one of several
  picked rows keeps the group, since the press may start a drag; a plain
  click then narrows to that row.
- **Tab stays put.** Indenting under a *folded* row now puts the row first
  inside it and opens the fold, because the row was standing right under
  the fold line. Before, it went last, vanished into the folded branch and
  turned up at the bottom. Under an open row it still goes last, which is
  the line it was already on.
- **Add all to track says what it did.** It places everything it can, then
  names any row it could not place and why, in a line under the toolbar
  (`refusedRows`). For example, a subsection with no section above it reads
  *it needs a section above it — drag it onto one*. It used to pass such
  rows over in silence, which looked like a button that did nothing.
- **Chosen rows in light blue** (from Ken: *the highlight looks just like the
  ones that are in boxes anyway … a light blue when you select or multiple
  select*). The selected row and every picked row take a pale blue band and
  a blue ring round the box. Blue is no tier's colour, so a chosen row can
  never be read as a chapter, section or subsection.

## The outline and the track, one structure (November 2026)

From Ken, 11 November: *a major error in the functionality is the outline and
the track view. The numbers don't correspond at all, and things don't show
up. So the chapter shown should be chapter 7 for craft … the way the outliner
corresponds to the track view is you have a scene or chapter that's the
overall scene or section box. Then you have a subsection or a beat. Anything
else below that is within that beat or subsection in a right-hand menu list
that needs to be dropped into the main manuscript or script.*

**What a row becomes is read from its depth, not its kind**
(`trackLevelOf`, `promoteKindIn`):

- a **chapter** row is the chapter band;
- the first structural level under a chapter (or at the top, without
  chapters) is a **section**, a box on the track — whether its row says Scene
  or Beat. A subsection-kind row sitting at the section level, which could
  never go on the track before, now goes as a section;
- the level under that is a **subsection**, a beat in the box;
- anything deeper is **beneath** its subsection: not sent to the track (*it
  belongs in its subsection, not on the track*), marked ↳ in the Outliner,
  and listed beside the page when the subsection is open (`rowsBeneathBeat`),
  ready to be written in.

This replaces the November rule that sent a subsection inside a subsection to
the track as a subsection of the same section. Rows already sent that way stay
where they are, and their writing with them; nothing is deleted.

**The track takes the outline's numbers** (`structureNumbers`). The outline
counts every chapter in it, those still planned too, so a chapter, section or
subsection that came from a row carries that row's number on the track, in
the book and in the Outliner alike: CRAFT is chapter 7 everywhere, its first
section 7.1. What was made on the track with no row is counted on from the
number before it.

### Passages: what sits under a subsection (15 November)

From Ken: *the only thing that'll show up in the script view is the
chapters, the sections, and then the subsections. Anything under a
subsection would just be considered a passage of that section. And so when
you write it, it doesn't title it… these passages will show up in the
right-hand note screen in the subsection… And you can edit those and add
them just like normal.* Asked where a passage's words go, he chose **in the
page, with no heading**.

- A row deeper than a subsection (`trackLevelOf` → `beneath`) is a
  **passage** (`passages.ts`). *Add to track* and *Add all to track* now put
  it in the book (it was refused since 11 November): a beat straight after
  its subsection, in reading order, so its words print in the manuscript
  under that subsection — **no heading, no number** (`subsectionHeading`
  marks it `passage`; `structureNumbers` leaves it out, and the subsections
  after it count on as if it were not there).
- **Not a box on the track.** The track draws a section's subsections only
  (`trackBeatsForUnit`); a passage chosen in the page lights its subsection
  there. Moving a subsection on the track moves its passages with it
  (`moveTrackBeat`).
- **The subsection's writing screen lists them** beside the page, under
  *Passages*: each to rename (renaming the row renames the passage), **Open**
  to write it, or **Put in page** for one still only in the outline, and
  **+ Passage** adds one at the end of the subsection (`addPassage`). A
  passage's own screen says whose it is and goes back to it.
- Nothing is stored to say a beat is a passage: it is read from where its row
  sits, so indenting or outdenting the row in the outline turns a subsection
  into a passage or back.
- Rows deeper than a subsection that were put on the track as numbered
  subsections before 11 November (2.2.4.1.3.1 and the like) become passages
  of the subsection before them as they stand. A subsection row that is not on
  the track yet should be added (*Add all to track* puts it in front of its
  passages).

#### Subsections that stood as sections; reordering passages (15 November)

Ken's book showed 2.2.1 and 2.2.4 (and 2.1.3) as section boxes beside 2.2 on
the track, though each is a subsection in the outline — rows put on the
track before depth decided what a row is. Their passages then read as
passages of the subsection before them.

- `alignScriptToOutline` (run on every outline change and by *Add all to
  track*) now first makes each such row what its depth says: a subsection
  of its section. The box's own first unclaimed piece of writing becomes the
  subsection (renamed to the row), anything else it held moves into the
  section, the box's summary is kept, and the emptied box is removed. The
  alignment then puts the passages under it.
- The *Passages* list beside a subsection's page has **↑ ↓** to reorder a
  passage among those beside it; the outline row moves and the page follows,
  as every outline move does. Nested passages are indented, and the list is
  in reading order (`rowsBeneathBeat`).

## Passages: a bold heading, folded out on the track, and under their subsection (December 2026)

From Ken, 6 December, with the manuscript showing The Big Boys' writing and
the same subsection's screen empty: *it should match … we need to add another
layer on the track view to where you can fold out the subsections … the track
view will need to be able to unfold just like the outline view*; and *these
leveled subsections or passages will be put in as slug lines or bold headings
without a number*.

- **A passage prints its name as a bold heading, never numbered**
  (`subsectionHeading` marks it `passage`, shown where it has a name and its
  heading is on; `headingLine` gives `**Name**`). It replaces the 15 November
  rule that a passage ran on untitled; the Heading switch still takes one out.
  Subsections still count 1, 2, 3 as though the passages were not there.
- **The track folds a subsection out to its passages, level by level**, as
  the outline does: a ▸ with the count on each subsection that has passages,
  and a ▸ on each passage that has passages under it (`parentPassage`,
  indented by `passageDepth`). Folded by default, kept on this computer;
  choosing a passage anywhere opens its subsection and every passage above it.
  A double-click writes it.
- **A subsection's writing screen shows its passages under it**, each under
  its bold heading and written in right there, so the screen reads as the
  manuscript does; *Open …* above each opens it alone.

## A passage that went onto the track as a section (December 2026)

Ken asked what the "Agents" section box was. It was a Section-kind row one
level under a subsection (The Big Boys), so a passage by depth, that had
been bound to a box of its own and showed on the track as a section.

`subsectionsOutOfSections` now repairs rows at passage depth as well as at
subsection depth: the box's writing moves into the section, the row is
bound to a beat, and the empty box goes, so the row is a passage of its
subsection. `mendStrandedSections` runs this, then aligns the script to the
outline, whenever a project opens; a project it changes opens unsaved, so
the repair is kept the next time it is saved.
