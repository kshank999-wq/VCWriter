# Addendum 02 — The writing workspace

Status: approved for build, 8 September 2026. Extends §5 (story structure)
and §6 (writing workspace) of the master specification, and replaces the
layout paragraph in `docs/brand.md`. The master spec says *what* the
structure is — tracks hold scenes, scenes hold beats, beats hold manuscript —
and asks for a professional editor with structural panels. It does not say
how those are arranged on screen. This addendum does.

## 1. Objective

The workspace is laid out like a non-linear video editor's edit page, for
writing. The left quarter, top to bottom, is the **master panel**: the
script itself, and under a second tab the research. To its right, above, is
the **viewport**, where an editor shows the picture and this shows the
story: the selected scene as it prints, or the whole story as a diagram of
its threads. Beside the viewport is the **inspector**, with the properties
of whatever is selected. Below them is the **master timeline**: the story in
order, its plot tracks as tracks, scenes as blocks in the tracks, beats inside
the scenes, and every setup, payoff and link drawn across it as a curve.
Selecting anything in any window selects it everywhere.

The arrangement is familiar to anyone who has used Causality (Hollywood
Camera Work) — script, tracks and blocks, properties — and the finish is
DaVinci Resolve's: flat dark panels, hairline separators, small uniform
controls, one accent, tracks with headers, a playhead, pages along the
bottom. The palette does not change; it is `docs/brand.md`'s black, gold and
red. What changes is that the gold is spent sparingly, on selection and the
working accent, and the surfaces do the rest.

The workflow itself is VC Writer's own. Nothing here copies another
product's behaviour; the layout is what is familiar.

## 2. Names

These are the names used in the interface and in code. Earlier names in
parentheses are retired.

| Name | What it is |
| --- | --- |
| **Master timeline** (was: structure board, timeline strip) | The story in order, below the viewport: ruler, acts, links, then one track per plot track |
| **Timeline & Viewer** (was: viewport) | Above the tracks, where the viewer would be: the scenes in time, and the characters, themes and links that run through them |
| **Plot pop-up** | The plot's summary and arc, opened from a track's track header |
| **Plot track** | A track on the master timeline; a story thread (§5.1) |
| **Scene block** (was: unit column, scene group) | A scene or chapter as it appears in a track, with its beats inside |
| **Links track** | The row of the timeline where setups, payoffs and story links are drawn |
| **Master panel** | The left editor window: the **Script** tab and the **Research** tabs |
| **Script** (was: the beat editor) | The whole manuscript in story order, editable in place |
| **Inspector** | Properties of the selected beat, scene, track and act |
| **Page bar** | The row of pages along the bottom: Write, Preview, Editors, Read back, Captures, Recovery |
| **Act marker** | A labelled point in the story order, drawn as a band on the timeline |

"Plot track", "scene", "chapter" and "beat" keep their meanings from §5.

## 3. Layout

The Write page, which is the workspace, in the proportions of an editor's
edit page: a quarter for the script column, and of the rest just under half
for the viewport above the tracks.

```
┌ title bar ─────────────────────────────────────────────────────────────────┐
│ VC WRITER · Project title                    pages · beats · words  Focus ⚙ │
├──────────────┬────────────────────────────────────────────────┬────────────┤
│ MASTER PANEL │ VIEWPORT   Page | Threads   SC 2 · MEGA CHURCH  p. 1 / 4 │ INSPECTOR  │
│ Script│Resrch│ ┌──────────────────────────────────────────┐  │ Beat       │
│ ─────────────│ │                                          │  │  title     │
│ ▾ Sc 1 · HOME│ │      the scene, as it prints             │  │  status    │
│   ▾ Home life│ │                                          │  │ Scene      │
│     INT. …   │ └──────────────────────────────────────────┘  │ Track       │
│     He liste…│  1 / 13 · Home life     ⏮ ◀ ▶ ⏭              │ Act        │
│   ▾ On the … ├════════════ divider ═══════════════════════════┴────────────┤
│     …        │ Pages │ 1        │ 2      │ 4              │ 5   │           │
│              │ Acts  │ ACT I ────────────┤ ACT II ─────────────────         │
│              │ Links │   ╭───────────────╮      ╭──────╮                    │
│              │ P1 Main    [Sc 1 ▸ ▸ ] [Sc 2 ▸ ]   [Sc 4 ▸ ▸ ▸ ]             │
│              │ P2 Subplot              [Sc 3 ▸ ]         [Sc 5 ▸ ]          │
│              │ + Scene  + Beat  + Track  + Act    zoom ───●───   Inspector ▣ │
├──────────────┴─────────────────────────────────────────────────────────────┤
│              WRITE  PREVIEW  EDITORS  READ BACK  CAPTURES  RECOVERY        │
└────────────────────────────────────────────────────────────────────────────┘
```

This is the **default** arrangement, not a fixed one. Each section sits in
one of four places and can be moved to any other, or taken out into a window
of its own; §8 has the rules.

The title bar carries the two controls that must not depend on any
particular section being in the workspace: **Research**, which opens the
research window (§7), and a chip for each section that is currently in a
window of its own, which brings it back. Research used to be a tab beside
the Script, which meant that taking the Script to another monitor took
research with it; that was wrong, and it lives here now. The rooms —
Research, Layout, Sculptor, Outliner, the narrative map — and **Focus** are
drawn as **raised buttons**, from Ken: they are the things a writer's eye
looks for on the bar, and a flat word among flat words is not found. The
raised look is one rule in `styles.css` (a gradient over the panel colour,
a highlight along the top edge, a shadow under; pressed sinks it), and it
is the base `button`, so the manuscript bar's *Chapter* and *Passage*, the
timeline's tools and the chips wear it without being told; `button.ghost`
is the one that stays flat, being a word that acts rather than a button.
Focus, while it is on, is drawn pressed. The **Save now** button that sat
beside the save state is gone: it was *File ▸ Save* (`Ctrl/Cmd+S`) a
second time, and the state word (*Saved*, *Unsaved changes*) says all the
bar needs to.

The strip along the top of each section — its name, the menu of places, and
the control that takes it out — is 18px and carries nothing else, because a
section's own controls belong inside it.

- The divider between the master panel and the stage drags, as does the one
  between the viewport and the timeline. Both positions are remembered per
  machine (a preference, not project data).
- The inspector is 300px and can be hidden from the timeline toolbar or with
  `Ctrl/Cmd+Alt+I`; hidden is remembered too.
- The timeline can be hidden with `Ctrl/Cmd+Shift+L` to give the viewport
  the height, and shown again the same way.
- Focus mode (`Ctrl/Cmd+Shift+F`, `Escape` to leave) keeps only the Script,
  full width, and dims the title bar. Unchanged from §6. A **Leave focus · Esc** button sits at the top right while it is on,
  because the title bar is dimmed and Escape is a thing a writer has to
  know; and focus is **dropped** whenever the writer goes anywhere else — a
  room over the page, another page — since a room that closed onto the
  focus view again left no way out. The title bar's *Close* is gone: it
  closed the project, which is *File ▸ Close project*, and it sat where a
  writer looking for a way out of a view would press it.
- Below 1100px of window width the inspector hides itself.

The other pages (Preview, Editors, …) are unchanged and fill the area
between the title bar and the page bar.

## 4. Master timeline

The horizontal axis is **story order measured in pages**, and therefore in
time: a page is a minute (§5), so the ruler carries both and the toolbar's
zoom is the scale of a sequencer. Each scene block is as wide as the pages
it takes. The floor under an empty scene is a *fraction of a page* rather
than a fixed number of pixels, so every block answers the zoom — a timeline
whose short clips stop responding to the zoom is not a timeline. A long
scene is a wide block, and a glance at a track says where the story's weight
is. That is §5.1's "track dimensions adapt to contained material" made
literal.

Tracks, top to bottom, each with a header on the left the way an editor
names its tracks:

1. **Pages · time.** The ruler: the page each scene starts on and the minute
   it starts at, at the block's left edge; the tail carries the total of
   both. A zoom slider on the toolbar sets pixels per page; ruler and blocks
   share the scale.
2. **Acts.** Act markers as labelled bands from one marker to the next. A
   project without markers shows an empty track; `+ Act` on the toolbar
   starts one at the selected scene. The band is the only place the display
   face is used inside the timeline.
3. **Links.** Every setup and payoff (§7.3) and every story link (§7.4) whose
   two ends fall in different scenes, drawn as a curve from the scene where
   it starts to the scene where it lands. A setup with a recorded payoff is
   a solid gold curve; one still waiting for its payoff is a dashed curve
   that ends in the air; a story link is a thin muted curve. Hovering names
   it; clicking selects the scene it lands in. This is the track that shows
   whether the story's promises are kept, in one look.
4. **One track per plot track**, in track order. The header carries the
   track's code — `P1`, `P2`, the way an editor labels `V1`, `V2` — its name
   (rename in place), scene count and collapse. Clicking the code opens the
   **plot pop-up**: the plot's name, kind and colour, its **summary**, and
   its **arc** — how the thread develops — as text to think in, over the
   workspace. Closing it returns to the tracks with nothing else changed;
   what was typed is kept as it was typed. In
   the body, that track's scene blocks sit at their story position, and the
   space a scene in *another* track occupies is left empty, so blocks line up
   vertically across tracks and the eye can read the interleaving: main plot,
   subplot, main plot. A collapsed track is one thin row of bars.

A **scene block** shows its sequence label and title in a header and its
beats as compact rows — a status glyph, the title, and at the right a dot
per character who speaks in the beat, in the character's colour (§6) —
stacked in order. A beat the writer has coloured carries that colour as an
edge on its row, and in the Script and the Threads view.
Beats stack **down** the block, and past a set number the next one starts a
column beside them, so the block grows **wider** rather than taller and
never grows a scrollbar. How many is a preference — five by default — set
once, per machine. A scene of twelve beats then reads as three short columns
instead of one column whose end you cannot see. The block is as wide as its
pages *or* as wide as its beats need, whichever is more; every track shares
the same columns, so the tracks stay lined up by story position either way.

**One click selects, two open.** Clicking a beat row selects it; clicking a
scene's header selects the *scene* — highlighted, and the thing a new beat
goes into — and double-clicking it opens the **scene pop-up**.
Double-clicking a beat row opens the **beat pop-up**. Selecting a scene must
not open a window over the writer: a click is how you say *this one*, and
saying it should cost nothing.

What the toolbar adds follows from that. **+ Beat** goes into the scene last
clicked into, including one with nothing in it yet — which is exactly the
scene you select before adding its first beat, and the one that has no beat
to be found by. **+ Scene** goes into the track last clicked into, whether
that was a track's header or a scene inside it, so a chapter never lands in
another plot because that is where the cursor happened to be.

Blocks collapse to a header. The **playhead** is a
gold rule through every track at the left edge of the selected beat's
scene, the way an editor's playhead marks the frame; it moves when the
selection does. A scene that is **switched off** (below) is drawn dimmed
with a dashed edge, still at its story position.

### The scene pop-up

Opened from a scene block, or by double-clicking a scene bar in the Script.
Laid out the way an editing program's clip dialog is, and differently from
the plot pop-up:

- The **scene's name**, top centre. To its left the sequence label and the
  track; to its right the **in-script switch** and Close.
- Under the name, for a screenplay, the **slugline** as three fields —
  INT./EXT., the location, the time of day — exactly as it reads in the
  script. They are not stored anywhere of their own: they read from, and
  write back to, the scene's first scene-heading element, so a heading
  typed in the Script shows here and one set here appears in the Script. A
  scene with no heading yet gets one at the top of its first beat. A novel
  or short story has no slugline, so the row is not there.
- A **left column** that fills itself from the text: the **characters**
  who speak in the scene, in order of first line, and the **setups and
  payoffs** placed in or landing in the scene (§7.3), each marked *setup*
  or *payoff*.
- A **right column** listing the scene's **beats** in order. Selecting one
  and pressing **Split at this beat** cuts the scene there: that beat and
  everything after it become the next scene along — same track, untitled,
  taking the story position immediately after this one, with everything
  after it scooting along as an editing timeline does. Nothing about the
  manuscript changes; the script reads exactly as it did before the cut. A
  cut at the first beat would leave an empty scene behind and is refused.
  Double-clicking a beat in the list opens it in the writing screen (§7).
- The rest: status, label, summary, notes, the beat and page count, and how
  long the scene plays.

The **in-script switch** takes the scene out of the script without
deleting it: off, the scene leaves the Script, the page view, the preview,
every export and the page count, and stays on the timeline, dimmed, where
it opens and switches back on. It is a way to hold a scene in reserve
while trying the story without it. The field syncs with the scene.

### The beat's screen: where the writing happens

Double-clicking a beat — on the timeline, on its name in the Script, or on
the **✎** in the Script's margin — opens **the writing screen**: that one
beat, most of the window, the page on a desk. This is the main writing
place. It has no sidebar: what is not the page is one bar across the top,
carrying the three things that belong to the beat as a whole.

- The beat's **name**, centred, captioned *Beat name*.
- **Version**: the version being written, every kept version by name, and
  *New version…*. A new version asks for a name inline and starts as a copy
  of the working text, which is kept under its old name; what is typed from
  then on belongs to the new one. Choosing a kept version brings its text
  back and keeps the text that was there in its place. A beat holds as many
  versions as the writer wants, each in full. The Script shows the working
  version's name beside a beat that has more than one.
- **In script**: a checkbox. Off, the beat keeps its text and leaves the
  script, the page count and every export — the same switch a scene has
  (§4) — and its row on the timeline is struck through.

Below the bar is the page, and nothing else — and it is a **page**, not a
column of text on a dark ground. US Letter is 8½ by 11, and a script's
margins are an inch and a half at the left, where the brads go, and an inch
on the other three sides. That leaves a six-inch column, which is exactly
sixty characters of 12pt Courier: the geometry the paginator counts in, so a
line that turns here turns on paper. The rules across it are the printed
page breaks, from the same paginator the PDF uses.

The **Page** control in the status line scales the whole page rather than
the text alone, from 75% to 160%, so what is on screen stays a page and
never becomes a wider one. The rest of the status line names the scene and
track the beat is in, its word count, and the two keys.

The writing screen is the same component whether it opens over the workspace
or in **a window of its own** on another monitor (§8); the bar carries the
control that moves it there.

Colour, status, summary, links and what the beat sets up or pays off are
the **inspector's** business (§9) rather the page's, so that the
writing screen is the page.

### 7.1 The two keys

The manuscript is written the way Final Draft taught a generation to write
one, and the rules live in the domain (`editing.ts`) so they are pinned by
tests rather than by a keydown handler:

| Style | Return gives | Tab makes this line | Shortcut |
| --- | --- | --- | --- |
| Scene heading | Action | Action | Ctrl/Cmd+1 |
| Action | Action | Character | Ctrl/Cmd+2 |
| Character | Dialogue | Parenthetical | Ctrl/Cmd+3 |
| Parenthetical | Dialogue | Dialogue | Ctrl/Cmd+4 |
| Dialogue | Action | Character | Ctrl/Cmd+5 |
| Transition | Scene heading | Scene heading | Ctrl/Cmd+6 |

**Return** starts the next line in the style that continues the work;
**Tab** re-types the line you are on; **Shift+Tab** walks back. (Causality's
variant starts a new line on Tab and sends a cue to dialogue; Final Draft's
is the table above, and it is the one implemented.) Return on an empty
parenthetical drops it and returns to the speech. Shot is Ctrl/Cmd+7 and a
note is Ctrl/Cmd+9; prose has heading, paragraph, blockquote and scene break
on 1–4, and Tab there walks the ring in place.

**A line becomes what it plainly is.** Type `INT.` or `EXT.` at the head of
an action line and it is a scene heading; type `CUT TO:` on its own and it
is a transition. Shot detection (`ANGLE ON`, `INSERT`, `POV`) is off by
default, because those are words writers use in action.

**SmartType.** A character cue completes from the cast and from every cue in
the script, offering whoever is most likely to speak next — the beat's own
speakers first, and the one who just spoke last, because dialogue
alternates — with the extensions `(CONT'D)`, `(O.S.)`, `(O.C.)`, `(V.O.)`
offered on the likeliest few. A slugline completes from the headings the
script already has, plus every location it knows crossed with INT./EXT. and
the times of day, so the second scene in a location is a few keystrokes.

**(MORE)** and **(CONT'D)** are the paginator's, and have been since §6 of
the main spec: a speech split across a page break is marked at the foot and
resumed under `NAME (CONT'D)`, and a scene heading or a cue never ends a
page.

**Emphasis.** `Ctrl/Cmd+B`, `I` and `U` put bold, italic and underline on
the selection, and take it off again. It is written into the text with the
marks the screenplay world already uses — `**bold**`, `*italic*`,
`_underline_`, `\*` for a literal star — so a project file stays plain text
(§14) and a script exported to Fountain keeps its emphasis. A mark counts
only when it is closed, so `5 * 3` and `a_b` are what they look like.

While writing, the styling is drawn *under the cursor*: behind each line
sits the same characters wearing their emphasis, marks and all, dimmed. The
editor does not become a rich text engine and nothing shifts as it is
typed. On the page — the viewport, the preview, the PDF, the printed
document — the marks are gone and only the emphasis is left, and the
paginator wraps on the printed text, so a bold line takes the width it will
actually take.

**Dual dialogue.** `Ctrl/Cmd+Alt+D`, or the **⇹** beside a character cue,
prints that speech beside the one above it, which is how two characters are
shown talking at once. The mark sits on the cue and means "alongside the
one above", so a beat's text stays one flat list of elements: a speech with
nothing to sit beside is an ordinary speech until there is. The pair is
edited side by side in two columns exactly as it is printed — two
27-character columns with 6 between them, in the 60-character body — and it
moves to the next page as one, never split under a `(MORE)`.

**Text from somewhere else.** Paste a scene from a mail, a text editor or
another program and it arrives as typed elements, not as one block to
re-type by hand: the reformat tool (`reformat.ts`) reads the shape a
screenplay has even in plain text — the capitals, the blank lines, the
parentheses — and gives back sluglines, cues, parentheticals, dialogue,
transitions and action. Hard-wrapped lines are rejoined into the paragraph
they were before someone's column width broke them, a cue whose speech was
left in the block below it is put back together, and Fountain's forcing
characters (`.slug`, `@CUE`, `>TRANSITION:`) are honoured. A paste with
nothing to read — a phrase, a single line — is left to the ordinary paste.

The same reading is available after the fact: **Reformat**, in the writing
screen's status line, re-reads the beat's plain lines and leaves every line
that was deliberately styled exactly as it is. It offers itself only when
it would change something, so a beat that is already a script leaves it
greyed out, and running it twice does nothing further. Elements keep their
identity through it, so nothing hanging off them is lost.

Every pop-up writes through the same domain mutations as everything else,
as the fields are typed; Close returns to the workspace with nothing else
changed.

The **toolbar** along the bottom of the timeline: `+ Scene` (after the
selected scene, in its track), `+ Beat` (after the selected beat, in its
scene), `+ Track`, `+ Act`, a zoom slider, and the inspector toggle. The
nouns follow the format: "Chapter" for a novel. A new scene or beat is
selected as it is created and its title takes focus for typing.

Everything reorders by drag and by keyboard, as today:

- Beats: within a block, and between blocks in any track.
- Scene blocks: along the story axis, and between tracks. A block dropped on
  another lands before or after it in story order; dropped in a track's
  empty space at a position, it takes that story position in that track.
- Tracks: by their track header.
- Keyboard: `Alt+↑/↓` moves the focused beat within its scene, a scene
  earlier/later in the story, or a track up/down; `Alt+Shift+↑/↓` moves a
  beat to the previous/next scene, or a scene to the previous/next track.

### 4d.8 A book's board sizes the column

From Ken, on a short-story collection, 8 November:

> *the part with the beats in it is super narrow, and then it has a huge
> area next to it … it'll stretch to a limit to where you see more of the
> beat. And then it shrinks to a limit to where it's narrow, but not a
> sliver.*

A script's scene is a page or two, so drawing it as wide as its pages costs
nothing and shows its length. A book's section can be forty pages, and its
beats only build down, so most of that width was empty board.

On a prose board (novel, short stories, instructional), the horizontal zoom
now sizes the beat column itself (`beatColumnWidthAt`), and a section is as
wide as its column (`columnBlockWidthAt`):

- the writer's beat width at the default zoom
- wider as the zoom goes in, up to `BEAT_COLUMN_CEILING` (420 px), or the
  writer's own width if they dragged it wider
- narrower as it goes out, down to `BEAT_COLUMN_FLOOR` (100 px), where a word
  or two still shows and the hover card carries the rest

*Fit* fits every section's column into the room (`fitColumnZoom`). Where that
many sections cannot fit at the floor, the board scrolls. The grip reads its
scale off the column as drawn, so a drag does not jump. A script, a stage
play and a series keep page-wide scenes.

## 4a. The scene's screen, restyled

From Ken, with a handoff and a mockup: *this is going to apply to all the
scenes throughout all the modules. If it has this function, just want to
clean up the UI make it look a little more elegant.* A **visual restyle in
place** — every binding, every act and the save-as-you-type are what they
were — so what is worth writing down is the handful of places where a look
turned out to be a statement about the work.

**The breadcrumb is two lines.** *Chapter 1 · Main plot* on one line reads
as one fact with a separator in it; split, the first line says **what this
is** and the second, behind a dot in the track's own colour, says **which
plot it is on**. Two questions, two lines, and the colour is the track's
rather than a legend.

**The name is set in the reading face, centred, and is not made
uppercase.** It is the thing the writer typed, and a screen that shouts it
back in capitals is a screen that has edited it.

**The switch says what it is rather than *Off*.** *Off* means nothing on
its own — off *what*? — so a writer has to toggle it to find out, which is
the one thing a switch should never require. It reads **In manuscript** or
**Not in the manuscript**, in the format's own noun, so it is *In script* on
a screenplay and *In book* on a textbook. It is a `role="switch"` with
`aria-checked`, which is the same statement made to a screen reader.

**What it is comes before how it turns.** The fields are ordered **Status
and Label**, then **the polarity pair**, then **Summary**, then **Notes**,
because a writer opening a scene asks *what state is this in* before *how
does it move*, and the drafting state is the field they change most often.
The polarity pair is **one strip** rather than two loose selects with an
arrow between them: *begins* and *ends* are one reading (addendum 13 §1),
and two controls that must be read together should look like one control.

**The status carries its colour inside the control.** `UNIT_STATUSES` in
`entities/structure.ts` is the **one table** that says what the five states
are called and what colour each is, read by the select's dot and by
anything else that draws one — a second list would be a second answer to
*what colour is Revised*.

**The counts are on the headings and the figures are in a status bar.**
Each side section carries a count beside its name, and the beat count, the
page count and the reading time moved out of the middle of the form — where
they sat looking like another field's help text — into a bar at the foot,
beside **✓ Saved as you type**, which is where a program says how things
stand rather than what to type.

Two things the handoff asked for are **deliberately absent**: the dashed
**+ Add character** and **+ Link a setup** buttons. Both lists are
**readings** — the cast comes off the cues in the writing and the promises
off the passages that were tagged — so neither has anything a button could
add, and a button that can only refuse is one that lies. What is there
instead is a sentence saying what makes a name appear: *No one speaks yet.
A name appears here when they do.*

Below 900px the two readings go **over** the form rather than three columns
squeezing into nothing — at 860px the status select was showing *First
dra*.

## 4b. The two acts in the side column

From Ken, after §4a shipped without them: *wire them to the cue and tag
menu*. §4a left the dashed **+ Add character** and **+ Link a setup**
buttons out because both lists are readings and a button there could only
refuse. That was right about the lists and wrong about the buttons: a
reading is not a reason to have no act, it is a rule about **what the act
must do** — the act that makes the reading true, rather than a second list
beside it.

**+ Add character writes a cue.** `sceneCast` is everyone who speaks,
read off the `character` elements, so the only way a name can appear in it
is for a cue to exist. `bringIntoScene` in `packages/domain/src/scene-cast.ts`
writes one at the end of the scene's writing, with an empty speech after
it, and then the beat opens in the writing screen so the line can be
typed. Nothing is recorded anywhere else, which is why cutting the speech
takes the name off the list with nothing run — a stored list of who is in
a scene would go on naming her.

The act lives **beside the reading it feeds**, and `cueOffer` answers
before it can be asked for: either a refusal a writer can act on (*MIKE
already speaks here*, *There is nothing written here yet to put a cue in*)
or the sentence saying what a press would do. `bringIntoScene` refuses the
same things again, so a caller cannot get past the reading by not reading
it — `trackRemoval`'s shape. The cast the writer already has is offered as
suggestions, and a name typed is taken as well; it **never files a
character record**, because `notedCast` does that from the cues and doing
it here would be a second answer about who the project knows. On prose the
control is **absent rather than greyed**: a novel has no cue, and its
characters are in its sentences.

**+ Link a setup opens the manuscript's own tag menu.** Literally the
same `PlantSetupOrPayoff` the right-click opens, anchored to the beat the
scene's writing ends in — two screens that can make a promise would be two
answers to what a promise is. No passage is selected, because a writer
standing in the scene's screen has not pointed at a line, so the note they
type is the description. A scene with nothing written has no beat to
anchor to, so the button is absent there too.

## 4d. The zoom that fits, and the zoom that stops

From Ken:

> In the timeline viewer and in the tracks view, the zoom needs to be able to
> compress it even more. So it should be able to compress it all the way down
> to where you can see everything on the screen. And then you can zoom it all
> the way out to where it's really big, to where you can see all the beats.
> Right now, you can make the beats stretch way out, which is not needed. You
> just need to be able to read them. And then when you zoom in, it only zooms
> in very, very little. I like to be able to see the entire timeline when you
> zoom. So you can select things quickly, find them. And when you hover over,
> it'll give you the chapter. So if it's too compressed to see it, if you
> hover over it, it will give you that chapter heading. Same in the timeline
> and viewer.

### 4d.1 What was measured

Driven on an 88-page novel at 1440 × 900, with the board 773 pixels wide:

| Zoom | Track drawn | In a window of |
| --- | --- | --- |
| 160 (the default) | **14,269px** | 773px |
| 40 (the old floor) | 5,166px | 773px |

**Nothing is a new mechanism here. The range was wrong at both ends, and two
floors did not belong at the compressed one.**

- `spanWidth` put a **fixed 40-pixel floor** under every scene, so forty
  chapters could not be drawn in less than 1,600 pixels however far the slider
  went: *everything on the screen* was arithmetically impossible.
- the tracks widened a scene to hold its **beat columns at 132 pixels each**,
  a floor that did not scale with the zoom at all — six beats, 408 pixels, at
  any zoom.
- and 600 a page is a scene two screens wide, which is the stretch he says is
  not needed. Measured at the top of the old slider, **one beat ran 2,089
  pixels across**.

### 4d.2 Both ends

**The compressed end is a map rather than a reading.** `ZOOM_FLOOR` is four
pixels a page, which draws a four-hundred-page novel in sixteen hundred —
nothing on it is legible and nothing is meant to be, which is what the hover
is for.

**The expanded end stops where the beats are read.** `ZOOM_CEILING` is 240.

And the 40-pixel floor becomes **three**, which is what it was for: a scene
still a mark you can see, hover and drop on, never one that vanishes. Forty
was right for a slider that stopped at forty a page, where it bound on
nothing — `MIN_SPAN_PAGES` is half a page, so above a zoom of eighty it never
fires, and **nothing at an ordinary zoom moves**. A test pins that.

### 4d.3 Fit is a reading

`fitZoom` is the pixels a page at which the whole story fits the measured
stage — addendum 20 §9e's rule in a **fourth** room, and addendum 15 §15's
*whole story means the whole story fits*. Nothing is stored: widen the pane,
or write another chapter, and *Fit* means something else with nothing run.

It is **a statement while it holds and a press once it does not**, which is
§9e's own rule — the same word drawn the same way in both states would be two
states that look alike.

**The parent measures the room and hands it over.** The grid, its sticky head
and what it reserves at the tail are the parent's own layout, so a control in
the toolbar guessing at them would be a second answer to how wide the board
is. The first draft did guess, and Fit landed **16 pixels over**; told the
real number it lands exactly.

`TimelineZoom` is **one control for both screens**, which each had written out
its own `min={40} max={600}` by hand — two answers to how far a story may be
compressed.

### 4d.4 A beat is a chip or a tick

Below a width there is no room for a chip, and the block takes its page width
alone: the beats are drawn as **marks** — still every beat, still in order,
still carrying its colour and its status, and still answering §4c's hover.

**It is read off the block's own width rather than off the zoom**, which the
first draft got wrong and driving the real board caught: a global threshold is
a claim that every scene is the same length, and on a novel imported a chapter
to a section an eight-page block drew ticks at a zoom where it had three
hundred pixels to spare. A long chapter showing its beats beside a two-line
scene showing ticks is not two vocabularies — it is the truth about the two of
them.

And **a chip is a chip**: a block scales with its pages because that is the
axis, and past a couple of hundred pixels there is nothing more of a chip to
read. `BEAT_CHIP_MAX` caps the list and the rest of the block is the block.

### 4d.5 Chrome that cannot be read is chrome that is not drawn

The same rule, found by looking at the compressed board three times:

- a **block** thirty pixels wide was still drawing its grip, its ×, its fold
  and a *+ passage* button, every one clipped to three letters;
- a **band of the acts row** drew one clipped letter each — *T, L, L, T, S* —
  for ten chapters running;
- a **ruler cell** drew *9 8:3*: a page, a space and two thirds of a timecode,
  which says less than the page alone.

All three read as a fault rather than as a map. Each keeps what a map needs —
the colour, the position, the hover — and drops what it cannot say.

### 4d.6 The hover gives the chapter

A block's `title` said **how to click it** and nothing about what it was,
which is of no use at all on a compressed board, where the name is two pixels
wide and the hover is the only way to read it.

`describeSpanAt` says where in the book it falls and then what it is called,
in the format's own noun, with the keys after it — §4c's **one hover, one
answer**, so there is no second tooltip over the same block. It is on the
tracks and in the viewer alike, Ken's *same in the timeline and viewer*.

Driving it caught the fault it would otherwise have shipped with: on a novel a
chapter marker sits on the unit the chapter opens with, and that unit is
called what the chapter is called, so it read **Chapter 3 — Lantern · Chapter:
Lantern** — one answer said twice on one line, which is addendum 28 §4a's
fault in a tooltip. Where the division already names it, the division line is
the whole of it.

### 4d.7 Driven

An 88-page novel at 1440 × 900, after:

| Zoom | Track | Beat chip |
| --- | --- | --- |
| 240 | 2,128px a chapter | **143 × 26** |
| 40 | 352px | 143 × 26 |
| 4 (Fit) | **773px — the whole story, exactly the window** | a 2px tick |

## 5. Timeline & Viewer

Where an editing bay shows the picture, this shows the story — and it shows
it **in time**. A page of script is a minute of screen time, which is the
rule the industry budgets and schedules by, so the axis across this screen
is a running time and the length of a scene is how long it plays. The
header carries the whole thing's **runtime** on the right, the way a viewer
shows a timecode.

Two rows stay put at the top while everything else scrolls:

- **Time.** The minute each scene starts at.
- **Scenes.** The scene as a block, its number and its title, as wide as it
  plays. Clicking one selects it; the selected scene keeps the gold
  playhead edge it has on the tracks below. A scene switched off (§4) is
  drawn dimmed.

Under them, the threads that run through the story — and only threads,
because this screen answers "who and what is where", not "what does it
say":

- **Characters**, a heading of their own directly under the scenes, holding a
  row per character filled in every scene they speak in, each in that
  character's colour: who is in what, in one look. The heading folds them
  away — a cast of thirty is a lot of rows, and the scenes above them are
  what most of the work is about — and whether it is folded is remembered
  per machine. The cast keeps itself: a character joins the list the first
  time a cue names them (§16).
- A row per **theme**, filled in every scene it is linked to (§7.4).
  A theme leaves no trace in the text, so this is the one thread the writer
  draws by hand.
- The **links between objects** (§7.4), as curves from the scene one end
  falls in to the scene the other does. Clicking one removes it.

**Isolating a character** — the dropdown in the header — leaves their row
alone and dims every scene they are not in, which is how you see at a
glance where someone is in the script and where the gaps in their arc are.

**Zoom** sets pixels per page, the same unit the tracks below use, and it
changes the width of *every* block: the floor a short scene is given is a
fraction of a page rather than a fixed number of pixels, so an empty scene
still grows and shrinks with the zoom instead of sitting at one width.
Both this screen and the tracks have their own zoom, each remembered.

The page itself is not here — the Script (§6) is the manuscript, and the
Preview page prints it — and neither are the promises or the beats, which
belong to the tracks and the scene's own screen.

## 6. Master panel: Script

**The Script is the finished thing.** All of the manuscript, in the order it
will print (§5, §14) — every scene in story order, every beat in its scene,
every element in its beat — set as it will be delivered: the format's real
page geometry, its indents, its capitals, on paper, with the page breaks
ruled exactly where the printed pages break. This is where the work comes
together and is read; the writing itself is done in a beat's own screen
(§7). Moving a beat or a scene moves its text here, because the page is the
structure rendered, not a second copy of it.

What is *about* the story rather than in it is off by default and comes back
one **Display** toggle at a time, in a thin bar above the page:

| Toggle | Shows | Default |
| --- | --- | --- |
| **Scene headings** | The sluglines. A screenplay only — prose has none | On |
| **Scene names** / **Chapter names** | The scene's number and name, editable in place: structure, not manuscript | Off |
| **Beat names** | The beats' internal titles, which never enter the manuscript (§5.3, §19), each with its version when it has more than one | Off |
| **Acts** | An act bar where a marker starts | On |
| **Page breaks** | A rule and page number where the printed page breaks | On |

A writer reading for flow and a writer working on structure want different
amounts of scaffolding, and this is the one control that decides it. The
choice is per machine, not project data (§14).

The page opens with the title and the author, the way a script does. Putting
the cursor in a beat's text selects that beat, and selecting a beat anywhere
else scrolls the Script to it; the selected beat is marked by a gold rule in
the page's left margin, and a beat given a colour by a rule in its own. A
beat or scene switched off (§4, §7) is not on the page at all.

**The Script is written in, not only read.** Putting the cursor in a line
and typing is the same edit the beat's own screen makes, through the same
mutations, with the same two keys (§7.1), the same auto-typing, the same
emphasis and the same dual dialogue: the page is the manuscript, not a
preview of it. What the writing screen adds is a page of its own to do it
on, one beat at a time, and it does not compete with the Script for
double-click: hovering a beat offers a **✎** in the left margin that opens
that beat's screen, and the footer says plainly that you can also just type.

The Script also opens in **a window of its own** (§8), which is what makes
the second monitor worth having: the finished script on one screen, the beat
being written on the other.

### 6.1 The title page

**The Script screen carries no title.** Page one is page one. What used to
sit above the first beat — the project's title and a by-line — was a heading
over the *work*, and a heading over the work is not a page of the document.

The title page is a real page, made with the project and kept in it, edited
from **File → Title page**. It carries what the industry page carries:

| | |
| --- | --- |
| **Title** | Or a **graphic** in place of it — a logotype, up to 5MB, held in the project so the page travels with the file. The graphic *is* the title: the words are not set underneath as well. |
| **Episode** | Under the title, where a series puts it |
| **Written by** | The name. The words *Written* and *by* are the page's, not the writer's |
| **Source** | What it was written from: "based on the novel", "an original story" |
| **Source author** | Who wrote that |
| **Contact** | Foot left: agent, telephone, email, as many lines as needed |
| **Draft date** | Foot right, with a **Today** beside the box |
| **Revision** and **Notes** | Centred under both, where "FINAL PRODUCTION DRAFT" goes |

**The words are the page's, not the writer's.** *Written* and *by* are set on
lines of their own above the name, so **Written by** holds the name and
nothing else — there is no second field asking for the same thing under
another label. The source has the same shape: the line, then *by*, then who
wrote it; a source typed with a trailing "by" has it taken off rather than
printed twice, and one with nobody named under it gets no dangling *by*.

**The page in two halves.** The title sits in the top one, centred in it — so
a logotype falls halfway between the top of the page and the middle — and it
is set **four times the manuscript's size, in bold**. Everything else begins
at the halfway mark and runs down from there, with the foot at the bottom.

Left empty, the **title and the author are the project's own**, so a project
made five minutes ago already has a title page and nobody types their own
name twice. Filling either in overrides it — which is what a writer wants
when the script is titled one thing and the file another.

The page is drawn **beside the fields**, at the proportions of a sheet, as it
will print. A title page is a layout — where the title falls, what sits under
it, what is at the foot — and a column of labelled boxes tells you nothing
about whether it looks right.

Only what has been filled in is drawn: an empty line printed for a contact
nobody entered is worse than no line. It prints where **Print the title
page** is ticked in Page setup, and nowhere else.

**An episode has one of its own.** A series is a run of scripts, each going
out on its own, so each episode carries its own front page — its number, its
name, its draft date — on the marker that starts it. Starting an episode
opens this screen for it, already knowing which episode it is; **double-click
an episode in the rail** to open its page again.

An episode's page falls back to the series' **field by field**: an episode
that names only its own date still carries the series' title, credit, contact
and logotype without them being typed a second time. A new episode is not a
blank front page — it is the series' with this episode's number on it.

**And it prints with its episode**, at the head of that episode's own run
rather than once at the front of the stack. A printing of a series is a stack
of scripts, each opening with its own front page, and the run is broken there
the same way a chapter page breaks it (§11): an episode never begins halfway
down somebody else's page.

**Each episode numbers from its own page one.** A series is a stack of
scripts, not one long document: page two of episode three is page two, the
way it would be if that episode had been printed on its own. So an episode
begins on paper of its own and starts the count again — and it does so
whether or not its front page is printing, because the numbering belongs to
the episode and not to whether its cover is being run off.

A front page **takes no number and gives none away**: the page after the
front page of episode two is that episode's page one, and the covers between
the scripts are counted in neither. As everywhere else, page one carries no
number on it; the number starts appearing at two.

Where the first episode starts at the first scene, its page *is* the front of
the document and the project's own is not set in front of it: the episode's
page already carries the series' title and credit. Where there is a script
ahead of the first episode marker, the project's page opens the document as
it always did. **Print the title page** in Page setup governs all of them
together — a writer who does not want a title page does not want eleven of
them — and the Preview draws them exactly as they print.

#### The contents page

A stack wants a list at the front of it saying what is in the stack, so a
series opens with the same contents page a book does (§12) — the series'
title at the head, the word *Contents* under it, one line for each episode.
What the line *says* on the right is where the two part, because a stack of
scripts cannot be pointed at the way a book can.

| Column | What it says |
| --- | --- |
| **Length** | How long that script runs. Counted from the pages as they lay out, not estimated; the covers between the scripts belong to no script and are counted in none of them |
| **Sheet** | How far into the stack it begins: every leaf of the printing counted from the front, the contents page being sheet one. It points at the episode's cover, because that is where the episode begins — or at its first page where it has no cover |

**The sheet is not the page the script prints.** Each episode numbers from
its own page one, so "turn to page 34" would name three pages at once. The
sheet is how far to count in, which is the question a reader of a stack
actually has, and the two columns are headed so the one cannot be read as the
other. A book, numbering straight through, needs neither: it gives the page,
under no heading at all.

It carries the series' title, so it stands as the front of the document with
nothing needed in front of it: where a contents page opens the printing, the
project's own title page is not set ahead of it, the same way an episode's
cover is not doubled by one.

Only a series has one, only where there is **more than one episode** to list
— a contents page naming a single script is a sheet of paper saying nothing —
and only where **Contents page** is ticked in Page setup. It is its own
switch: turning the covers off leaves the contents, and turning the contents
off leaves the covers.

Alone in the application, this screen **does not save as you type**. What is
typed is a draft, drawn on the sheet as it goes; **Update page** puts it in
the document and **Cancel** throws it away, leaving nothing waiting the next
time it is opened. A title page is the front of a thing that goes out to
people, and trying a credit line on for size should not be the same act as
changing it.

### 6.2 Continuous, or pages

The first control in the Display bar is the one that decides what the page
*is*:

| Layout | What it draws |
| --- | --- |
| **Continuous** | One column, scrolled, with a numbered rule where each printed page breaks. The default. |
| **Pages** | The script as sheets of paper — 8½ by 11 — one after another, scrolled through. |

The sheets are the paginator's, not a guess at them. `pageBreaks` says which
element opens each printed page, and a beat whose elements straddle one is
drawn in two runs, on the sheet each run belongs to; the beat's keyboard, its
cue list and its element ids are unaffected, because only the *drawing* is
divided. Act bars, scene names and beat names print nothing and take no
printed lines, so each is held until the first manuscript run after it and
goes onto whichever sheet that lands on — otherwise a scene name could sit
alone at the foot of a page while its first line is over the leaf.

The page is the printed page: 8½ by 11, an inch and a half at the left where
the brads go and an inch on the other three sides, 12pt Courier on 12pt —
six lines to the inch — which is what makes fifty-five lines fill the nine
inches between the margins, and a blank line between every block, which is
what the paginator counts. The line that turns on screen is the line that
turns on paper. The sheet's height is a *minimum*: if a page's content ever
runs a line long the paper grows rather than the words being cut off.

**Page** sets the size, from *Fit width* — the default, because a page is 8½
inches and the Script's own column is not — up to 135%. The size is a
transform on the finished stack, not a multiplier on each of those lengths:
scaling the lengths would re-round the type at every step (at half size 12pt
becomes 8px, whose characters are not half as wide as 12pt's) and the page
would quietly stop being the page. Scaled this way the geometry is identical
at every size, and a sheet in a quarter-width column is laid out at 816 by
1056 and merely drawn at 359 by 465.

Pages are written in exactly as the continuous view is. It is the same
manuscript, the same mutations and the same two keys; what changes is where
the paper ends.

### 6.3 The gear: paper, ink and face

Everything about *how the page looks* is behind one gear at the left of the
bar, rather than strung across it. The bar above a page should be the page's.

- **Paper and ink.** Four papers a manuscript is actually read on — white,
  cream, cool grey, night — and, under them, a colour for each, because a
  writer who wants their own is not wrong. The ink follows the paper when a
  swatch is picked and can be set on its own after.
- **Typeface.** Courier, Courier Prime, Consolas, Georgia, Times, Palatino.
  What is *not* on offer is a size: the column stays sixty characters wide
  whatever the face, because that is what makes a page a page, and the size
  control is the page zoom of §6.1.
- **Layout**, the continuous/pages choice of §6.1.
- **What shows**: the display switches that used to be chips in the bar.

None of it is project data. A colleague opening the file should not inherit
somebody's dark mode, so it lives with the other per-machine preferences.

Large projects: the view renders every beat, and the performance test in the
domain package is the gate; when it fails, the loader lazy-reads beats, not
the view (ADR 0002).

### 6.4 Prose: the manuscript, and how it sets its paragraphs

**A novel and a short story are not scripts, and are not called one.** In
those two formats the section is **Manuscript** — in the workspace, in the
strip above it, in the window it opens into on its own (§8), and in the list
of what has gone to another monitor. Nothing else about the section changes:
it is the same finished pages under the name its writer uses for them.

The beats in those formats are set as prose. There is no screenwriting
format in them at all — no sluglines, no cues, no parentheticals; the
element types are paragraph, heading, block quote and scene break, and the
page is standard manuscript geometry: 12pt Courier, double spaced, 25 lines
to the page in a sixty-character column.

**A paragraph is marked one way or the other, never both.** Which one is a
property of the document — the writer sees the style they chose while they
are writing, and it comes out of the printer the same way — so it is set in
**File → Page setup**, under *Paragraphs*, and it is offered only in the two
prose formats. Each choice is shown rather than described: four lines of
type set the way it sets them.

| Style | The page |
| --- | --- |
| **Indented** (default) | Standard manuscript format. Paragraphs run on with nothing between them, and each new one opens with a five-space **first-line** indent. The rest of the paragraph is flush — an indent on every line would make a block quote of it. |
| **Blocked** | No indent at all, and a blank line between paragraphs instead. How most people read on a screen. |

A paragraph resumed at the top of the next page is set flush: the indent
belongs to the paragraph's opening line, not to wherever the page happened
to break.

### 6.5 Scripts: which house the page is set in

A screenplay page is a physical object, and there is more than one of them.
The same twelve-point Courier is laid out four different ways depending on
who the script is going to, so **File → Page setup** offers the four under
*Script format*, each shown rather than described. It is a property of the
project rather than of the machine: the choice changes the geometry, and
therefore the page count, and two people opening one script have to be
looking at the same thing.

| | The page |
| --- | --- |
| **US single-camera** (default) | What Final Draft opens on, and what a feature, a streaming drama and a single-camera comedy are written in. US Letter, 55 lines, a sixty-character column. Scene heading and action at 1.5"; the cue at 3.7"; the wryly at 3.1", wrapping at 5.6"; dialogue at 2.5", wrapping at 6.0"; the transition at 6.0". Single spaced. |
| **US multi-camera** | The traditional sitcom, shot on a stage in front of an audience. The same page opened right up so it can be written on: the speech is double spaced, the cue comes in to 3.0" with the speech at 2.5", and everything that is not spoken — headings, action, wrylies — is set in capitals. Half an hour of it runs forty-odd pages rather than thirty, which is the format doing its job. |
| **BBC drama** | A4 — 8.27" × 11.69", so 58 lines in a fifty-seven-character column. The cue in at 2.5" with the speech a wide block directly under it rather than a column down the middle, and a double blank line at every change of setting. Scene headings are not set in bold. |
| **BBC taped** | The studio layout, and what a taped drama or a multi-camera show was shot from. The cue is not a line at all: it sits out at the left edge, beside the first line of what the character says, and the speech is a column to its right from 3.1". That leaves the whole right-hand side of the page clear, which is where the crew wrote their camera cues — the reason the format exists. |

**Everything else about the vertical spacing is the same in all three, and
is not negotiable.** Exactly one blank line before a scene heading, before
an action paragraph, before a character cue and before a transition — and
never two. **Zero** inside a speech: the cue, its wryly and the words are
consecutive lines. A speech is one block, and a blank line inside it is the
mistake every writer spots at a glance.

### Act breaks

A network episode is written in acts with a commercial between them; a
feature and a streaming episode have none. So it is a tick — *Act breaks*,
under the format, offered only in a script — rather than something guessed
from the format.

With it on, each act **starts on a page of its own**, however much room was
left on the one before, with its name centred and underlined at the head of
that page and `END OF …` centred and underlined under its last line. The
acts are the act markers already on the timeline, named the way the project
numbers its markers — set the numbering to words and they read ACT ONE.

**A parenthetical wears its brackets.** They go on the line the moment it
becomes one, with the caret between them, and come off again if the line is
re-typed as something else — what the writer wrote is the words, not the
punctuation. One left half-open closes itself when the writer leaves it.

## 6a. The right-click, everywhere, and a beat carried into a new scene

Ken, 20 September: *there needs to be a right-click menu pop-up when you
select a beat, to split a scene at that point, just like in a screenplay.
That needs to be universal across the entire program — when you select
something, you have the tools in a right-click menu to edit it. And you
should be able to drag a beat into a new lane and it'll create a new scene
or section.*

**One menu.** `ContextMenu.tsx` is the right-click for the whole program:
the manuscript's lines, the timeline's beats and scenes, the Layout rail's
*Add a part* and the Sculptor's cards all open it at the pointer, so a menu
looks and behaves the same wherever it comes up — a press anywhere else
closes it, so does a scroll (a menu pinned to a place on the screen is
wrong the moment the page moves under it), Escape closes it, the arrows
walk it, and it opens leftwards near the right edge. An item that cannot
be done *right now* is **greyed with the reason in its title**, never
dropped — *Split the scene here* on a scene's first line tells the writer
why nothing would happen — while an item that does not apply to this kind
of thing at all is absent, the program's rule.

**On a line of the manuscript** (`BeatBody.tsx`, so it works everywhere the
manuscript is edited): *Split the scene here* (the noun table's word, so a
novel says *chapter* and a textbook *section*) makes the line the first of
a new scene, exactly as a screenplay's, and *New beat from here* cuts the
beat — `splitUnitBefore` and `splitBeatBefore` from `dividing.ts`, the
same primitives the bar's Chapter and Passage tools are built from. Then a
rule, and what the writing can become: characterization, an index entry,
a setup or a payoff, a theme or a motif, a research link, a figure. An
empty line still opens the menu, the splits being about where the line
stands rather than what is on it; the writing items are greyed on it.

**On the timeline** (`MasterTimeline.tsx`): a beat's right-click offers
*Open*, *Split the scene before this beat* (`splitUnit`, greyed on the
first), *Carry it into a new scene* and *Remove*; a scene's offers *Open*,
*Add a beat*, *Collapse* and *Remove the scene and its beats*.

**A beat dragged into a new scene.** While a beat is in the air, every
track's tail and every empty slot — the story positions where another
track's scene stands — light up with *+ new scene*, and a beat dropped
there becomes a scene of its own, on that track, at that story position:
`beatIntoNewUnit` in `dividing.ts`, a new unit holding only that beat,
right after the one it came from where no position was asked for. What is
left behind is left as it is — a scene emptied of its last beat stays
standing, empty and visible, where removing it silently would take a name
and a marker the writer may want.

## 6b. Joining several into one, and splitting where the cursor is

From Ken: *you should be able to shift click several beats and we need a
right-click pop-up menu… in this one it'll be merge. But if you're within a
beat and you right-click, you can split a beat at that point, where the cursor
is at. And that should be true for scripts, series, anything that has beats or
sections, even in the one for textbooks, so in the subsections, you should be
able to either join those.*

Half of it was standing. The right-click menu on a beat is §6a's, the split at
the cursor has been on the manuscript's own menu since addendum 21, and
`dividing.ts` has held **split before an element** and **merge the neighbour
in** since the divide tools. What was missing is the act a writer actually
performs: picking a **run** and joining it.

**Shift picks the run, and it is a range from the selection.** The far end is
held by the track and the near end is the project's own chosen beat, so an
ordinary click clears the run and the two can never disagree. The marked beats
are tinted, because a menu that says *Merge 3 beats* over a screen showing no
three beats is a menu nobody trusts.

**The domain answers before the act can be asked for.** `beatsJoin` and
`unitsJoin` return either a refusal a writer can act on — *They do not follow
one another*, *They are in different ones* — or the sentence saying what
joining would do: *3 beats become one, called Opening beat. Not a word is
cut.* `joinBeats` and `joinUnits` refuse the same things again, so a caller
cannot get past the reading by not reading it. It is `trackRemoval`'s shape,
and the promise is the one the cuts already make: **not a word moves**.

Two rules are worth keeping. A run must be **adjacent** — joining the first and
the third would have to carry the second's writing along with it, which is a
reordering nobody asked for. And two units on **different tracks** are not
joined, because the story order runs across the tracks and joining those would
take a scene off its subplot silently. A break carried by an absorbed unit goes
with it, which is the one thing a writer would not guess, so it is the thing
the sentence says.

None of it names a format. Every menu reads `nounsFor`, so this is *Merge 3
beats* on a screenplay, *Merge 3 passages* in a novel and *Merge 3
subsections* in a textbook, and *Join it into the section before* one level up,
with nothing written twice.

The menu grew a **note** for it: what an item would do, said under its label
rather than in a hover nobody sees. The item is still named by its label alone,
so a menu can be found by what its items are called.

## 6c. Undo, for everything

From Ken: *everything you do needs to be able to undo using control plus Z,
back at least 10 steps.* And, of §6b: *we need to be able to do the same with
sections — if we split a section, add a beat, we need to be able to click the
two sections and re-merge them, and it needs to be true for all the modules
that have this function.*

There was **no undo at all**. What made it a day's work rather than a month's
is one fact about this program: **every change to the document is a pure
function of the document**, and every one of them goes through the same
`update` in `use-project.ts`. So the step before an act *is the document before
it*, and undo is a stack of documents rather than a stack of inverses. No
module has to know undo exists, nothing has to describe how to take itself
back, and **an act built tomorrow is undoable the day it is written** — which
is the only way *everything you do* can be true rather than a list somebody
maintains and forgets.

Keeping whole documents is cheap for the same reason: a mutation rebuilds the
collection it touches and shares the rest, so fifty steps is fifty small spines
over one set of beats. Fifty rather than Ken's ten, because it costs almost
nothing and ten is not many after a few minutes of rearranging.

Two rules decide **what a step is**, and both are in `history.ts` where they
can be tested.

**The writer's acts, and not the program's.** The writing clock records a
sitting once a minute through the same `update`; without `isWritersAct` that
would drop an undo step into the middle of a paragraph and throw the redo stack
away while somebody typed. It compares the top-level references — a mutation
rebuilds one collection and shares the others — so it is exact, cheap, and
**derived rather than listed**: a module built tomorrow is covered on the day
it is written.

**Typing is one step; an act is always its own.** A burst within 700ms folds
into the step it continues, and the fold **keeps the earliest** of the run,
because a writer who types a sentence and presses undo wants the sentence gone
rather than its last letter. What stops an act folding into the typing before
it is `shapeOf`: typing changes words and nothing else, while adding, removing,
splitting or joining anything changes one of the counts. That is the case a
plain timer gets wrong, and gets wrong exactly when a writer most wants their
merge back.

Two histories are deliberately dropped rather than offered: opening another
project (a different document has a different history) and adopting a merge
from the cloud (not this writer's act, and taking it back would resurrect a
document the other side has moved past).

`Ctrl`/`Cmd`+`Z` and `Ctrl`/`Cmd`+`Shift`+`Z`, and **Editor ▸ Undo / Redo** so
it can be found. The keys are handled by the program rather than left to the
field under the cursor, because a typed letter and a merge are both in the same
stack already, and two undos on one screen would fight over which had happened
last.

And §6b's gesture is now at **both levels**: shift-click a run of sections and
the scene's own right-click offers *Merge 2 scenes* with the same sentence,
where with nothing marked it offers *Join it into the scene before*. The run is
taken **along the track** rather than along the story, because the story order
runs across the tracks and a run picked through a subplot would offer to join
scenes that are not neighbours on the screen.

## 6d. The writing screen moves

From Ken: *when you open a beat, you should be able to grab the top bar and
drag it around and be able to drag it to another screen if you want.*

That is **two gestures and not one**, and the difference is the whole of what
was built. A page drawn inside a window cannot leave it; what leaves is a
window of its own, which §8's ⧉ has made since the workspace grew satellites.
So the bar moves the screen **on the desk**, and the button beside the × puts
it **on the other monitor**, and saying that in one sentence would have meant
building something that could not be done.

The move itself is small. A `<dialog>` is centred by the browser, so being
moved is the one state that places it; the bar hands `BeatDialog` a pointer and
it holds a left and a top while the pointer is down. Three decisions.

**Where it stands is kept nowhere.** Not in the project, which is the writing,
and not on the machine either — a screen that opens where a writer left it a
fortnight ago is one they have to go looking for. Opening a different beat is a
fresh screen and it opens centred, which is where a dialog belongs until
somebody says otherwise.

**The bar is a handle only where it can be** — absent in the beat's own window,
which has nothing to move within and a real title bar already. The cursor says
so, a bar that moves and a bar that does not otherwise looking identical.

**A control is a control.** The bar carries the beat's name, the draft picker
and *In script*; a press on any of them is that control's and never the start
of a drag, or naming a beat would slide the screen out from under the pointer.

## 7. The research window

Research is where the material is kept **before, during and after** it is
used in the script — a working inventory, not a junk drawer — so it is not
a quarter of the screen with a strip of category tabs across the top. It is
its own window over the whole of the workspace, opened from **Research**
beside the Script tab, and closed with `Escape` — or, on a second monitor, a
real window of its own (§8), which is where it and the other two rooms belong
if there is a screen for them.

Three columns:

| Column | What it is |
| --- | --- |
| **Folders**, down the left | The side menu: the views that are not places, then the folder tree, then the two other things that are not the script |
| **Contents**, in the middle | What is in the selected folder, as cards |
| **Detail**, on the right | The selected note itself |

### The side menu

**Everything** — the views that are not places to file in, and the part a
fixed set of folders cannot do: *All research*, *Not yet used*, *Used in the
script*, *Put away*. Each carries its count.

**Folders** — a tree. A folder holds folders: Characters ▸ Mike ▸ Journey,
with notes at any level. Each shows the count of what is in it *and*
everything under it, a colour of its own, a **+** that makes a folder inside
it, and a **×** that removes it. Removing a folder never loses anything:
its notes and the folders under it move up to where it was. The six seeded
folders (Characters, Ideas, Plot Points, Locations, Props, Themes) cannot be
moved or removed, the way Causality's blue folders cannot; everything else
can go anywhere. Dragging a note onto a folder files it there, and dragging
a folder onto another files that — except into itself or its own
descendants, which would cut it out of the tree.

Selecting a folder shows what is filed in it **and everything under it**, so
selecting Mike shows his journey too. The search box narrows whatever is on
screen, across titles, notes and tags.

**Also** — the two other things that are not the script: the **plot tracks**
as records, and the **setups and payoffs** tracker (§7.3). They were tabs in
the master panel; they belong in the one window that holds everything the
script is made from.

### The detail

Title, the note itself, tags, and the folder it is filed in (a select, so a
note can be moved without dragging). Under them: **Mark used** — as *used in
the beat I am writing* when there is one, which is the §7.2 workflow — and
**Put away**, both reversible, because moving something to used has never
been a delete. Then where it was used, and the related-elements panel
(§7.4).

Research also opens in **a window of its own** (§8), which is what a second
monitor is for: the material on one screen, the script on the other.

## 8. Sections, places and windows

A workspace is not a layout the program gets to decide. Someone cutting a
sequence wants the tracks big and the script small; someone drafting wants
the opposite; someone with two monitors wants the page on one of them and
everything else on the other. So the sections move.

### The four places

The workspace has four places a section can be — the tall column down one
side, the two stacked halves of the stage beside it, and the narrow column
on the far side — and four sections to put in them: the **Script**, the
**Timeline & Viewer**, the **plot tracks** and the **inspector**. Any section
can go in any place.

Each section carries a thin strip along its top: its name, which is also the
grip you drag it by; a menu of the four places, so the arrangement can be
changed without a mouse; and the control that takes it out into a window of
its own. Dragging one section onto another **swaps the two**. There is no
notion of an empty place or of a section pushed off the edge — four
sections, four places, and every rearrangement is a permutation of them. A
remembered arrangement that is not a permutation (written by an older
version, or by hand) falls back to the default rather than losing a section.

The arrangement is a preference, per machine, not project data.

### A section in a window of its own

Any of the four, plus the **rooms** — research, the Outliner, the Story
Sculptor, the Editors and, on a game, the narrative map — and **any number of
beats**, can be
opened as a real window and pushed onto another monitor. The window runs the
same renderer with `?pane=` naming what it holds: `script`, `viewer`,
`tracks`, `inspector`, `research`, `outliner`, `sculptor`, `editors`, or
`beat:<id>` — beats key on their own id, so two beats can be open side by
side. Asking twice for the same section raises the window that already exists
rather than making a second one.

**The rooms are the reason the list is not just the four sections.** Research,
the Outliner, the Story Sculptor and the Editors are each a whole screen's work
done *beside* the writing rather than in it, and each takes the whole of the
window when it is opened — so a writer with two monitors was covering the
script with the board they were building it from. Three of the four needed no
splitting to get out: they are already `position: fixed; inset: 0`, which in a
window of its own is simply the window.

**The Editors are the one that is a page rather than an overlay**, so the thing
left behind is the page bar sitting on a page that has gone. It is **marked
rather than removed**: *Editors* keeps its place on the bar with a **⧉** beside
it, and choosing it brings that window forward — a writer who could not find it
would reasonably conclude the build had lost it. Popping it out returns this
window to the writing rather than to a blank. In that window a finding **opens
its beat in a window of its own**, there being no Write page over there to send
anybody to, which is the arrangement the page is for: what is wrong on one
screen and the passage it is wrong in on the other.

A room is offered the move in two places, which are the same act: the **⧉** in
its own bar, beside the ×, and the item in the **Window** menu, ticked while it
is out there so choosing it again brings it back. The mark is **absent rather
than greyed** in the window that already is the room, because a window has
nowhere to pop out to.

**A room on the other monitor can do everything the docked one can.** The
Outliner still prints and exports: what goes to the printer is the document in
hand, which is the workspace's document over the link, so there is nothing to
flush and nothing missing. A window that could do less than the panel it came
out of would be a reason not to move it.

**A key this build has not got says so.** An unknown `?pane=` used to fall
through to the plot tracks, so a window opened by an older workspace, or from a
hand-edited URL, drew the tracks while its title bar claimed to be whatever had
been asked for. It now says which section it does not have.

**The workspace closes over the place a section left.** The Script taken to
another monitor does not leave a striped rectangle where it was: the column
disappears and the Timeline & Viewer and the plot tracks take the width. The
way back is the chip in the title bar (§3), which is in the same place
whatever is out — better than a hole in the layout, which costs the room the
writer moved the section to gain.

Closing the workspace closes them: the workspace holds the document, and a
window with nothing to edit and nothing to save it is worse than no window.

### One document, several windows

The windows edit the **same project**, not copies of it. A line typed in the
beat window is in the Script a moment later; a beat dragged in the tracks
moves its text in the beat window. Exactly one window — the workspace — holds
the document and runs the autosave, which keeps a single writer to the file.

The rule between them is the ordinary one for optimistic editing:

1. A window applies its own edit **at once**, so typing never waits for a
   round trip, and proposes the result to the workspace along with the
   version it was working from.
2. The workspace accepts a proposal whose version is the one it holds, and
   publishes the result to every window.
3. A proposal written against an older version is **refused**. The window is
   handed the current document and **replays** the edits it has not had
   acknowledged on top of it, then proposes again.

So two windows writing at the same moment keep both edits: the beat window
taking a beat out of the script while the workspace renames it ends with the
beat renamed *and* out of the script, and neither window shows a document
the other has moved past. A document older than the one in hand is ignored
rather than applied — a refusal that crossed with the acceptance of the very
edit it refused must not put back what has already been superseded.

Proposals and publications are coalesced to a few a second, so a held-down
key sends the document a handful of times rather than once per character;
what is on screen in the window doing the typing is never delayed by it.

The transport is not part of the rule. In the desktop application the main
process relays between windows and never reads what it relays; in the
browser preview the windows are tabs of the same origin and talk over a
`BroadcastChannel`. Both are the same three lines.

## 8a. The working surface takes the stage

From Ken: *I want to switch the timeline viewer and the plot tracks… I want
the timeline viewer at the bottom of the page, because the plot tracks are the
ones we're going to be working with, and the timeline viewer is basically an
overview. And I also want the plot tracks to be expandable height-wise — so you
can zoom, but I also want to be able to adjust the height of it too.*

**Both halves were mechanisms that already existed, pointed the wrong way.**
§8 has let any section swap with any other since it was built, and the stage
has had a drag divider between its two halves for as long. What was wrong was
the **default**: `DEFAULT_ARRANGEMENT` put the viewer on the stage and the
tracks in the strip beneath, which is a claim about which of them a writer's
hands are on, and it was the wrong way round. So the change is two words in
one record, and the reasoning is the part worth keeping — **a screen is
arranged around what is acted on, and the overview goes under it**.

Two things follow from the swap rather than being arranged separately, which
is the argument for making it there rather than in the markup. The
**Inspector comes with it**: it stands in the top row beside whatever is
there, and it describes the scene or beat that is selected — which is
selected on the tracks — so a column that sat beside the overview is now a
column beside the work. And the stage's **divider now sizes the tracks**,
because it has always sized whatever is on top; that is Ken's *adjust the
height of it too*, and it needed no new gesture at all.

**A new preference key, because the old one holds the old default.** The
arrangement is remembered per machine, so every machine that has ever opened
the workspace has `panes` written with the viewer on top — and for nearly all
of them that was not somebody choosing an arrangement, it was the one they
were handed. Changing the default alone would have reached **nobody who had
already opened the program**, which is exactly the shape of fault this project
spent the week finding three times over; `layout.pageZoom` replaced
`layout.zoom` for the same reason (addendum 20 §9e). `panes2` is the key, and
anybody who really had dragged the two apart puts them back with the one drag
that is already there. `tracksHeight` replaces `viewportHeight` on the same
argument: a height somebody chose for the *viewer* is not a height anybody
chose for the tracks. It opens at **0.58** rather than 0.48 — the surface
rather than the summary — and the floor and the reserve swap sides with the
panes, so the tracks can be dragged tall enough to work in and the viewer
clamps at its own minimum rather than vanishing.

**The divider is named for what it sizes.** Its label read *Resize the
viewport*, which was true of one arrangement out of twenty-four; it reads the
pane in the top slot now, so it says *Resize the plot tracks* by default and
says something else the moment the sections are swapped — the room's own rule
about a screen keeping a private copy of a fact, pointed at a label.

Measured on the real screen, with the **old** arrangement already written to
storage: the tracks take the stage at 580px with the Inspector beside them,
the viewer sits under at 337, and dragging the divider down 180px puts the
tracks at 764 and the viewer at its floor. Three tests in
`windows.test.tsx` spelled the old default out while testing the swap
mechanism, and were **updated rather than worked around** — the honest signal
that the default changed and the mechanism did not.

Short form is untouched: its arrangement is hard-coded (the sheet is the
document and the timeline is the strip under it, addendum 05 §3e) and its
split keeps its own `sheetHeight`.

## 9. Inspector

The properties of the current selection, as a column of collapsible
sections, top to bottom:

| Section | Fields |
| --- | --- |
| **Beat** | Title, status, summary, words and pages, characters who speak in it (derived from character cues, read-only), related elements (§7.4 — the panel that used to sit under the editor moves here) |
| **Scene** / **Chapter** | Sequence label, title, status, summary, notes, track (a select that moves the scene without changing its story position), pages |
| **Track** | Name, kind, colour, description |
| **Act** | The marker the selected scene starts: title and kind, or a control to start one |

Every field writes through the same domain mutations the panes use, so an
edit here shows in the Script and on the timeline at once.

## 10. Page bar

The row of pages along the bottom of the window, centred, in the display
face at 11px uppercase, the current page in gold with a gold rule above it:
Write, Preview, Editors, Read back, Captures, Recovery. It replaces the view
buttons that were in the title bar, which now holds only the project's
identity on the left and its state and actions on the right. Counts stay on
the page names (conflicts on Recovery); the research and setup counts move
to the master panel's Research tab.

## 11. Story order is global

This addendum changes one rule of §5 and §13. Until now the print order was
*track order, then scene order within the track*: every scene of the main plot
printed before the first scene of any subplot. A timeline cannot show that
as anything but wrong, because it is: a subplot scene belongs between two
main-plot scenes, not after all of them.

From this addendum, **scenes have one order across the whole project**.
`StructuralUnit.orderKey` is a position on the story axis, and a scene's
track is the row it is drawn in, nothing more. Beats keep their order within
their scene; tracks keep their order as tracks. The print order, the Script,
the Preview and every export follow the global scene order.

Existing files are migrated (format version 2): scenes are re-keyed in the
order they printed before — track by track — so nothing changes in the
manuscript until the writer moves something. The migration takes the usual
pre-migration snapshot.

## 12. Markers: acts, chapters, and what hangs off one

Every format puts points in its story, and every format means something
different by them.

| Format | What a marker is | What hangs off it |
| --- | --- | --- |
| Screenplay, stage play | An **act** | **Notes** — a script prints no leaf between its acts |
| Novel | A **chapter** | A **chapter page**, if the writer wants one |
| Short story | A **chapter**, numbered I, II, III | The same |

They are drawn on the **Timeline & Viewer** as an editing program draws
markers: a tick at the point in the story with its label beside it, in a row
of its own above the scenes, sticky like the rest of that header. Clicking
one opens it.

### Numbering

One scheme for the whole project, because a book whose chapters are numbered
three different ways is not a book: numbers, Roman numerals upper or lower,
letters, words (*Chapter Thirty-Two*), a symbol, or nothing. A format starts
with the scheme it is written in — Roman for a screenplay's acts and a short
story's sections, plain numbers for a novel's chapters — and the writer can
change it from any marker, which says that it changes them all. What the
writer types as a marker's *title* sits beside the number, never instead of
it. Each kind counts on its own, so parts do not disturb the chapter count.

### The chapter page

The leaf a book puts between chapters: the chapter's number, its name, an
epigraph, and a device or illustration. Each of the four is a switch, so a
page showing only a device on blank paper is possible, which is a real thing
books do. It sits a third of the way down the sheet, centred or ranged left.

It is **not manuscript**. Nothing on it is text the writer is writing, so it
lives on the marker rather than among the elements, and a printing can leave
every one of them out without touching a word — the Preview and the export
carry a switch for exactly that, and switching a page off keeps its design
for the next printing that wants it.

In the paginator it is a page of its own, ahead of the chapter it opens.
That is not a compromise: a chapter starts on a fresh page in every book ever
printed, so the story is paginated in runs between the leaves and the pages
are numbered straight through.

The graphic is held in the document as a data URL and capped at 5MB. The
project is a text file that syncs; a full-bleed photograph in it would make
every save enormous, and a printer's ornament is what this is for.

### The table of contents

A book opens with one: its title at the head, the word *Contents* under it,
and one line for each chapter — its number and name on the left, and on the
right **the page it opens on**, which is what a table of contents has always
said. A book numbers straight through, so that number is the number printed
on the page itself, and needs no explaining.

It points at the chapter's own leaf where it has one, and where chapter pages
are switched off it names the page the chapter falls on, which is the page a
reader would turn to. A contents page takes no number of its own, so nothing
in the manuscript is renumbered by adding one.

It is the same page a series is bound with — §17 has what a stack needs
instead — and the same rules hold for both: only where there is **more than
one** division to list, and only where **Contents page** is ticked in Page
setup. A screenplay has none. Three acts are not a table of contents; they
are three marks in one script.

### The older act-marker rules, unchanged

A marker is a label at a position in the story order: `{ id, title,
kind: 'act' | 'sequence' | 'note', unitId }`, meaning *this scene starts
this act*. It is not a container — scenes do not belong to acts — because
the master spec's hierarchy is tracks → scenes → beats (§19) and an act that
owned scenes would cut across tracks. A marker is deliberately light: rename
it, move it to another scene, remove it.

When the scene a marker starts is removed, the marker moves to the next
scene in story order, or goes with the last scene if there is none.

Markers are stored in the project file (`markers[]`) and synced like any
other structural record (`story_markers`).

## 12a. The chapter page, and how the book sets it

Built September 2026, from Ken's ask: *under Title page you'll have Chapter
page — this will help you build a chapter page. You can add an illustration,
name the chapter, put in some text or whatever you want. And the chapter number
will be taken from the next chapter, but it allows you to stylize the text.*

Most of what he described existed. §12's chapter leaf already carried a number,
a name, an epigraph and an illustration, and the number was already worked out
rather than typed. Two things were missing, and they are what this section is:
**a way in from File**, and **any control at all over how the type looks**.

### The way in

**File ▸ Chapter page…**, directly under **Title page…**, and absent in a
format that prints no such leaf.

It belongs there because a chapter leaf is the same kind of object as a title
page: *a page of the book that is not a page of the manuscript*. Nothing on it
is writing the writer is writing, which is why neither belongs on the writing
screen.

Until now the only way to reach one was to find its marker on the timeline and
click it. That is a fine way to touch up the chapter you happen to be looking
at and a poor way to design the leaf your book opens all its chapters with — and
a writer who had read that the feature existed had no way to find it.

### The split that shapes the screen

| | Whose it is | Where it lives |
| --- | --- | --- |
| Face, sizes, case, weight, tracking, the rule, how far down the page | **The book's** | `settings.chapterPageStyle` |
| Name, epigraph, illustration, what shows, alignment | **The chapter's** | the marker's `page` |
| The number | **Neither — it is worked out** | nowhere |

**One look for the whole book.** A reader who turns to chapter nine and finds
its heading in a different face has found a mistake rather than a design, so
there is deliberately nowhere to style one chapter page on its own. This is the
same rule §12's numbering has followed since it was built — *a book whose
chapters are numbered three different ways is not a book* — and it is the same
rule for the same reason.

**The number is worked out from where the chapter falls**, so moving chapter
nine makes it chapter eight and the leaf it opens with says so with nothing run.
There is no field for it here or anywhere else. The chapter list down the left
shows the number each one would print, which is how a writer can see it is being
derived rather than remembered, and a line under the controls says so in words —
because somebody looking for the box to type a number in should find out rather
than hunt.

### What can be set

Face (the manuscript's, serif, sans), and for each of the three lines — the
number, the name, the lines under it — size in points, case, bold, italic and
tracking. Plus a rule under the heading, and how far down the page the block
sits.

**Case is a real typographic setting rather than a change to the letters.**
*Small caps* is `font-variant-caps`, not upper-cased text: a heading whose
characters have been changed can never be set any other way again, and the
writer typed *The Drowned Bell*, not *THE DROWNED BELL*.

### One reading, three places

`chapterStyleVars` in `packages/domain/src/chapter-style.ts` turns the style
into CSS custom properties, and **it is the only thing that decides what they
mean**. The printed document carries them as an inline style, the on-screen
preview declares them on the leaf, and the dialog's own sheet is the same
`ChapterLeaf` component the preview draws — so the stylesheets on both sides
name no sizes, faces or cases of their own.

A preview exists to answer *what will this look like*. One that worked the type
out its own way would be answering a different question. The marker dialog had
its own hand-rolled copy of the leaf's markup; it now draws `ChapterLeaf` too,
because a second copy was a second answer.

### Everything here saves as you type

Deliberately unlike the title page, which does not. A title page is the front of
a thing that goes out to people, and trying a credit line on for size should not
be the same act as changing it. A chapter leaf is a look being tuned against the
sheet beside it, and a page that only updated on a button press would make that
impossible to judge.

### One bulk act

**Give every chapter a page**, and **None of them**. A book has thirty chapters
and a writer who has decided it opens each one with a leaf should not have to
say so thirty times. Nothing else about a page is touched, so a chapter that
already had a name and an epigraph keeps them.

## 13. The menu bar

A desktop application has menus. The workspace has grown enough controls that
hunting for them in the chrome is no longer reasonable, so there is a menu
bar across the top, and it is the same list twice: the bar drawn in the
window — which is what Windows shows and what the **browser preview** has —
and the native application menu the main process builds from that same list,
so a Mac gets its menus where a Mac keeps them and no accelerator can mean
two different things.

A menu item is **a command name and a label, nothing else**. What a command
does lives in the workspace, which is the only place that knows what is open.

| Menu | What is in it |
| --- | --- |
| **File** | **New project** (one item, `Ctrl/Cmd+N`), **New episode** *in a series only*, Open, **Import a script**, **Delete a project** (§13.1), Save, Save a copy, **Title page** (§6.1), **Page setup**, Print, Export PDF, Preferences, Close project |
| **Editor** | Find, Find next, Find and replace, Reformat pasted text, and the two editors of spec §8 — Daily and Final — plus Read back |
| **Reports** | Writing log, Story statistics (§15) |
| **Window** | The episode rail; each section **and each room**, ticked when it is in a window of its own and choosing it brings it back; this beat in its own window; bring everything back; focus mode; window preferences |
| **Help** | What this build does, About |

It is called **Editor**, not Edit, because the clipboard is not what it is
for. On macOS the clipboard roles are added to the native menu regardless —
an Electron application with no menu loses ⌘C, ⌘V and ⌘A entirely, because
on a Mac those live on the menu and nowhere else.

### 13.1 The projects on this machine, and taking one away

A writer accumulates projects: one real, three false starts, a script somebody
sent them, two imports of the same PDF. Until now the only way to be rid of one
was to leave the application and go and find the file, so **Delete a project…**
opens the list — the projects this machine has, newest first, each with its own
title, when it was last written and how big it is. Never the path: that is how
a list of projects becomes a list of directories.

It is offered on the **opening screen** as well as in the File menu. The menu
belongs to a window with a project open in it, and the screen a writer is on
when they have decided they have too many projects is the other one.

**Deleting is the only thing in the application that cannot be undone, so it
is the only thing that asks twice.** The row's Delete opens a question that
**names the project** — nobody can answer *are you sure?* about a thing they
cannot see the name of — and the confirming button is deliberately not where
the row's Delete was, so the second click cannot be the first one repeated.

Three things the question says, because each of them changes the answer:

- **Where it goes.** On the desktop the file goes to the platform's own bin —
  Trash, Recycle Bin — and is named as such, because a writer told their work
  is in the Trash knows exactly where to look and one told it was "removed"
  does not. In the browser there is no bin, and it says so rather than
  reassuring anybody.
- **When there is nothing to delete.** A file moved or deleted outside the
  application stays in the list, marked missing, because the row is the only
  way left to take it off — and the question says the file has already gone.
- **What it will not do.** The project this window has open cannot be deleted
  here at all: deleting the file under an open document leaves a window whose
  every save fails, so the row says *close it first* and the button is off.

A room's project is not in this list. A Writers Room script belongs to the
room, and taking it away is a decision made there by somebody who may not be
whoever happens to have this window open (addendum 07 §7).

**New project is one item, not six.** What kind of thing this is going to be
is the first decision of the work, and it is made on the project screen —
beside the title, the author, and a line on what each format does — rather
than picked out of a menu as a list of nouns. Choosing it opens that screen
over an open project, with **← Back to *the project*** on it: nothing has
happened to the work yet, and this is the way back to it.

**New episode is the exception**, and appears only in a series. An episode is
not a kind of project; it is a thing you do inside one, and a menu that
offers it in a novel is a menu that lies. The menus are therefore built for
the project that is open — one list, used by the bar in the window and by the
native menu, so the two can never say different things.

More menus go here as they are earned; the list is one function.

### Page setup

What a printing carries, in one dialog instead of scattered across the
Preview page. The Preview, the print and the PDF export read the same
answer, which is the only thing a page setup is for.

It is in two groups, and the division is the point.

**The document** — the things that are part of a manuscript:

| Switch | Default | |
| --- | --- | --- |
| Print the title page | on | What it says is its own screen, §6.1 — this only decides whether it prints. In a series it governs every episode's front page too |
| Contents page | on | The list at the front: a book's chapters with the page each opens on, §12, or a season's episodes with the sheet, §6.1. Only with more than one to list |
| Chapter pages | on | §12, and only for a format that has them |
| Scene headings | on | Off gives a read-through with no sluglines |
| Page numbers | on | Top right, from page two |
| Scene numbers | **off** | In the margins at both edges, as a shooting script sets them. A draft is not numbered; numbering one misrepresents it |

**Notes to yourself** — a reference copy, not the delivered draft. None of it
is the writing, so none of it prints by accident:

| Switch | |
| --- | --- |
| Beat titles | Authoring metadata (§5.3, §19) |
| Each scene's summary | |
| What each scene is linked to | Setups, payoffs, research, characters |
| The day and time it was printed | |

Annotations print **under the slugline, never above it**: a note above the
heading reads as belonging to the scene before. The scene's own notes come
first, then the beat's, because the scene holds the beat.

A scene number is set in the margins rather than in the column, so it takes
no room from the sixty characters the text is set in — the paginated text is
byte-for-byte what it is without numbering.

### Nothing but the document on the page

`@page` has a **zero margin**, deliberately, and the manuscript's real
margins are the page element's own padding. The `@page` margin band is the
only place a browser can draw its own furniture — the date, the time, the
file's name, its own page numbers, the URL — so with no band there is
nothing to draw in, and what prints is the document. The date and time are
available as a switch above, off by default, drawn by us on every page
(pages get separated) rather than once at the end.

### Find and replace

It searches the manuscript, not the screen: every beat in story order,
whatever is scrolled into view. Case and whole-word are switches; a match
list shows the line each hit is on, so the writer picks the right one instead
of stepping through forty; and stepping to a match **selects its beat**, so
the Script scrolls to it and the timeline and inspector follow — which is what
makes it useful in a document that is several windows wide.

Replacing is two buttons and never one. **Replace** takes the match in hand
and leaves the rest; **Replace all** says how many it changed. A replacement
rebuilds one element's text and leaves its id, its type and everything hanging
off it alone, and a beat with no match in it is not touched at all.

## 14. What a project can be

Six formats, and two of them are new.

| Format | Written as | Divided into | Opens each division with |
| --- | --- | --- | --- |
| Screenplay | Script | Acts | A note, not a page |
| **Series or episodic** | Script | **Episodes** | A title card |
| Novel | Prose | Chapters | A chapter page |
| Stage play | Script | Acts | A note |
| Short story | Prose | Chapters, in Roman numerals | A chapter page |
| **Short form** | Script | Acts | A note |

**Series or episodic** is a screenplay divided into episodes and holding the
elements of a series together across them. An episode is a **marker** (§12),
not a new kind of container: it is the same point in the story order that a
book calls a chapter and a feature calls an act, so everything markers
already do — the track on the timeline, the numbering, the page that opens
one — works for episodes without a line of new machinery. Episodes are
numbered `1, 2, 3` by default, because nobody writes *Episode IV* on a call
sheet, and their labels shout: `EPISODE 2`, the way `ACT TWO` does.

**Short form** is for commercials, web video, and the short pieces made for
social. The framework is here — the format exists and a project can be
created in it — and what it becomes is **addendum 05**: the Script is
replaced by an AV sheet, two columns with a frame and a duration against
each row, and the timeline carries the storyboard.

## 15. The writing log

The application knows when writing is happening, so it may as well keep the
record. A **sitting** is one stretch of work: the day it was, the hour it
started, the hour it ended, and the word count of the manuscript at each end.

The clock starts at the first keystroke into something you can type into,
and is held open by a tick a minute while the typing continues. When the
typing stops the ticks stop, and a gap of five minutes closes the sitting.
So the log measures **time spent writing**, not time spent with the
application open, which is the only figure worth having. Clicking around the
timeline for an evening is not writing and does not read as it.

Nothing about *what* was written is kept — no keystroke log, no text. The
sittings live in the project file, so the record follows the work to another
machine and into the sync, and a writer who never signs in still has their
own history.

The difference between the two counts is left to be worked out rather than
stored: the count at each end is the fact, and every reading of it is a
reading. A day spent cutting is honestly **negative**, and shows as a loss.

**Reports**, on the menu bar, opens two:

- **Writing log** — the figures across the top: days written, time at it,
  words, words an hour, the current streak and the longest one. Under them,
  **one line per day in a box that scrolls**, numbered the way a writer
  counts them — Day 1, Day 2 — with the date beside it, and opening to the
  sittings inside it with the hours each ran. A year of writing is three
  hundred lines, and they must not push the figures off the top. A streak
  counts only while it is still alive: one that reaches today or yesterday.
  One that ended a week ago is history, not a streak.
- **Story statistics** — what the document says about itself: words, pages,
  scenes, beats, how many are written, markers, tracks, research not yet used,
  setups not yet paid. **Research not yet used** is a way in rather than a
  number to read: clicking it opens Research on the notes nothing points at.
  A count of things unused is an instruction.

Both are read-only. A report that could be edited would be a claim rather
than a record.

## 16. The cast, and the headings it is filed under

Every project keeps its people under headings. **Main characters** and
**minor characters** in every format; a series has **recurring characters**
between them, because that is the distinction a series actually makes and the
one that decides who carries over into next week.

The headings are **data, not an enum**. Rename them, reorder them, add "The
family" or "The precinct" if that is how this story thinks. A character filed
under none is not lost — they are unfiled, and shown last.

They live in Research, under **Characters**: the cast at the top of that
folder, the notes about them below it. Not a second folder also called
Characters — one folder, the people and what is written about them.

What the headings are *for* is not tidiness. **The order here is the order
names are offered while a character cue is being typed.** Main characters
first, because they are who you are usually about to type. That is why filing
someone under "Main" is a working decision rather than a label, and why
`cueSuggestions` keeps the order it is handed instead of alphabetising over
it.

Removing a heading **unfiles** the people under it. It never deletes them.
Losing a character because a heading was tidied away would be indefensible.

### One master list

**Every name the script speaks with is in the cast**, whether it was typed
into a cue or entered in Research. A character cue *is* the act of
introducing someone; typing one and then having to enter the same name again
under Research is asking the writer to say it twice, and until they do, every
list built on the cast is wrong — who is offered while the next cue is typed,
the character track on the timeline, read-back's voices, an episode's
carry-over.

So a name typed as a cue joins the cast when the writer leaves the line —
not on every keystroke, or R, RU and RUV would become three people. It joins
**unfiled**: a name in a script is a character before anyone has decided how
important they are, and guessing that from one line would be inventing a
judgement. `MAEVE`, `MAEVE (V.O.)` and `MAEVE (CONT'D)` are one person; an
extension is how a cue is marked, not who is speaking. A name the cast
already knows as an **alias** is not added again.

Nothing is ever removed. Cutting a line is not saying the character never
existed, and a cast list that emptied itself as scenes were cut would be a
trap.

Typing a cue therefore offers the cast from the first letter, in both the
Script and the beat: type `M` and the Ms are there, `MA` narrows it, and the
name is complete without typing it out again.

## 17. Episodes

A series is one project divided into episodes, and **an episode is a run of
the story order** — it starts at the scene its marker is on and runs to the
scene before the next episode's. Nothing new holds it: no episode container,
no episode field on a scene. A container would cut across the tracks, and the
hierarchy is tracks → scenes → beats (spec §19); a field on the scene would be
a second source of truth for something the story order already says.

The consequence worth having: everything that already works on a run of
scenes — the timeline, the pagination, find, the reports — works on an
episode without knowing episodes exist.

### The rail

Down the right-hand edge, and only in a series. Shut, it is a tab; open, it
is every episode in order with its number, its name, how many scenes and
words are in it, and who is in it. Choosing one goes to it. Open, the rail
takes its room from the workspace rather than covering the inspector — a list
that hides the panel beside it is not worth having.

### Starting one

From the rail's **+ New episode** or **File → New episode**. Two questions,
and the second is the one that matters:

1. What is it called. Just a name; the **number is its position**, so
   episodes cannot disagree about what they are called.
2. **What comes over.** A list of switches, not a guess — and the answer is
   remembered, because next week the answer is almost always the same.

| Carries over | What it means |
| --- | --- |
| A character heading | Everyone under it joins the new episode's cast |
| Whoever spoke last episode | The people who actually had lines, whatever heading they are under |
| The setups still unpaid | Noted on the episode, where it will be read while writing |
| Plot tracks | The series' own tracks, or a fresh one for this episode |

Everything in a project is available to every episode already — one document,
one cast, one research shelf. So carrying over is not copying; it is
**deciding what the episode starts with in hand**. The cast it settles on
lives on the episode's marker, and is what puts this episode's people at the
top of the list while a cue is being typed (§16).

**What does not come over is any of the writing.** A new episode is a clear
slate: its own scene, one empty beat, and nothing in it. That is the point of
a new episode.

### Its own front page, and its number

An episode is a script that goes out on its own, so it has a title page of
its own, kept on the marker that starts it. Starting an episode opens that
page's screen already knowing which episode it is; **double-clicking an
episode in the rail** opens it again. It falls back to the series' page field
by field, and **it prints at the head of its own run** rather than once at
the front of the stack, with **each episode numbering from its own page
one**. The stack opens with a **contents page** listing every episode and how
long it runs — §6.1 has the whole of it.

**The front page is where an episode is numbered.** The number typed in its
*Episode* field is the number of that script — the first whole number in the
field, so "Episode 4 — The Lamp" is episode four — and it is what the rail,
the timeline and the printed page all call it. It is not the episode's place
in the running order: a pilot going out as episode seven is episode seven,
and a script written last week can be episode one.

**No two episodes carry the same number.** The screen says so while it is
being typed — *EPISODE 1 already carries that number* under the field, with
**Update page** held until it is changed — rather than throwing when the page
is committed. A new episode is given the **lowest number nobody has claimed**,
so the usual case needs no thought at all.

A page that names no number makes no claim, and the episode takes the lowest
free number underneath. And where a file merged from two machines arrives
with both claiming the same number, the earlier in the story keeps the claim
and the later falls through to the next free one: a document never shows the
same number twice.

## 18. Importing somebody else's script

Two readers, one builder. **File → Import a script** takes a Final Draft
document or a PDF, and the point is not to hold the pages — it is to arrive
with the thing **already broken up**: a scene per slugline, a beat to write
in, the cast filed under its headings, and every location on the research
shelf. A script that imports as one long block of text has not been
imported, it has been pasted.

### Final Draft

An `.fdx` is XML and it *says* what every line is, so nothing is guessed.
Scene headings, action, cues, parentheticals, dialogue, transitions and
shots come across as themselves; Final Draft's own styling comes across as
the marks the editor uses (§7.2); a dual pair keeps its pairing, with the
mark on the second speech, because here the mark means "beside the one
above". A paragraph type with no equivalent is named in the warnings and
brought in as action — never dropped in silence.

The parser is written rather than pulled in. `DOMParser` is a browser global
the main process does not have, an XML library is a dependency in the path
of opening a file, and FDX is a small, regular document.

### PDF

A PDF does not say what a line is. It says **where the line sits** — and in
a screenplay that is very nearly the same thing, because the format *is* the
indentation: a cue is 3.7in from the left edge, a speech 2.5in, a
parenthetical 3in, action and sluglines at the margin.

So the reader works from the left edge, and it **measures rather than
assumes** — **twice**.

The **margin** is the leftmost edge with real use behind it, settled outright
by the sluglines where the page has any, since a slugline is at the margin by
definition. Every other indent is read relative to it, so a script typed at
1.2in reads exactly as one typed at 1.5in.

The **character** is measured too, and for a while it was not. It was a
constant — twelve-point Courier, 7.2pt — and that is an assumption a scaled
PDF breaks in the worst possible way. Print a script "fit to page", or put
Letter content on A4, and everything lands at about 60% of where it should
be: the margin still comes out right, because it is measured, and every other
band comes out **proportionally short**, which shifts each one into the band
below it. A cue at 22 characters reads as 13 and imports as dialogue; a
speech at 10 reads as 6 and imports as action; only the parentheticals
survive, because brackets are asked before the geometry is. The script
arrives with its cues indented a little and its speeches at the margin —
looking nearly right, which is the hardest way for it to be wrong.

So the page is asked how wide its characters are, and **the cues answer**.
They can be recognised by their words alone — short, shouting, no full stop,
neither slugline nor transition — and the format puts them at a known 22
characters from the margin, so the distance to where the cues actually sit,
divided by 22, is the width of a character on this page whatever it was
printed at. Three cues at one edge before the page is believed, so a stray
shout in the middle of the action cannot rescale a script; a page with no
cues to ask keeps the constant, which is what a full-size script measures
anyway.

Three things it does besides classify:

- **Rejoins wrapped lines.** A speech that arrived as four lines is one
  speech. Two lines join when they are the same kind, at the same indent,
  and follow one another down the page.
- **Drops the furniture.** Page numbers, `(MORE)`, `(CONTINUED)` — printed,
  but nobody wrote them.
- **Takes the title page off the front.** It is page one, a handful of
  centred lines with no slugline among them. Left in, every one of those
  lines lands in the cue band, and the title and the author would come in as
  characters who speak once. The title and by-line are read from it instead.

Where the geometry is ambiguous the words are asked as a second opinion, and
anything decided that way is **marked**, counted, and reported — so the
writer is told what to check rather than finding it mid-draft.

### What is made

| Read | Becomes |
| --- | --- |
| Each slugline | A scene, titled with the slugline, with one beat holding the text |
| Each character cue | A character, filed by how much they speak, bound to their speeches so read-back can voice them |
| Each name the action introduces | A character too — with no lines, where the script never gives them one |
| Each slugline's place | A note under Research → Locations, with how many scenes and whether it is interior or exterior |
| The title page | The project's title and author |

**A cast read only from the cues is a list of speakers, not a cast**, and for
a while that is all this made. Every screenplay capitalises a character where
the action introduces them — and the ones with no lines at all are exactly the
people the convention exists for, so a silent character was not in the script
as far as the project was concerned.

So the action is read as well, and the risk runs the other way: a script
shouts at sounds and camera moves too. A run of capitals has to be no camera
direction, and then **one** of — a full name of two words or more, set off by
commas the way a script introduces somebody, or named in more than one scene.
A dog that BARKS once fails all three. The leading article is dropped before
any of that is asked, because *A* is a capital letter and "A SIREN" would
otherwise read as a two-word name — which it did, on the first real PDF it was
tried against.

Where the action introduces somebody in full and the cues shorten them —
*MARA OKONJO* cued as MARA, *DET. SGT. ANNE PARRISH* as PARRISH — they are one
person. The **cue stays the name**, because that is what the manuscript says
and what cue completion and read-back look for; the full name is kept as an
alias, which is what the cast already has for exactly this.

Who is a main character is decided by **speeches**, because that is the only
evidence a script offers: at least a dozen, or two-fifths of what the
busiest part speaks. It is a proposal, and refiling anyone is one click
(§16).

Before anything is made, the dialog **shows what was found** — scenes,
cast with their speech counts, locations, and every warning. An importer
that goes straight to a finished project asks the writer to audit a hundred
pages to find out whether it worked.

The imported project arrives **unsaved**: it is a document that has just
turned up, and where it lives is the writer's to say.

## 19. Drafting a beat, and writing in one

### A draft is the scene written again

Starting a new draft **clears the page**. The draft in hand is kept whole
under its own name, and the beat is a blank sheet — because that is what
drafting a beat is for. A pass that edits what is already there is a
revision, and `Start from a copy` is the tick that does it; the default is
the blank page, because a draft you can only edit is not a second attempt at
the scene, it is the same one with the corners knocked off.

Any draft can be made the working one again at any time. The one being left
is kept in its place, so switching back and forth loses nothing either way.

### Two drafts side by side

**Compare** opens the beat screen wider and sets a second page beside the
first: the draft being written on the left, one to read on the right, chosen
from a list of the rest. The page size comes down so both fit, and can be
put back.

The right-hand page is **read-only**, deliberately. Two live editors of the
same scene is a way to lose an afternoon's work, and what the second column
is for is judging one against the other, not editing both.

### Nothing on the line being written

There is no rectangle around the line being typed, no band behind it, and no
hairline under it. Anything that follows the cursor down the page is the thing
you end up looking at instead of the sentence — and it is in your eye all day.

The hairline was the last of them to go, and it went because Ken read a build
with one and called it distracting. It had a case: it said which line was
live. But the **caret** already says that, which is the whole job of a caret,
and the **style name in the left margin** says what is being written. Both of
those sit beside the words rather than on them, which is the difference.

The margin label stays. It is the one piece of furniture on the page that is
not drawn on the writing.

### The two keys

A scene always starts on **action**. From there:

| On | Tab | Return |
| --- | --- | --- |
| Action | → a character cue | a new action line |
| A cue, beside a name | **which voice is this?** — the extensions | → dialogue |
| A cue, having been asked | → a parenthetical | → dialogue |
| Dialogue | → a parenthetical | a new action line |
| A parenthetical | → dialogue | → dialogue |

Typing into a cue offers the cast as you go, this episode's people first and
main characters before minor ones (§16, §17).

Tab beside a name is the one that is new: rather than moving on, it asks
**which voice this is**, and offers the extensions the industry recognises —
each with its full term and what it means, because `(P.A.)` on a menu tells
nobody anything. Choosing one puts it on the cue and swaps whatever was
there; choosing "no extension" takes it off. Only the Tab *after* that walks
on to the parenthetical, so the question is asked once and never gets in the
way.

| | | |
| --- | --- | --- |
| **The standard three** | `(V.O.)` `(O.S.)` `(O.C.)` `(CONT'D)` | Voiceover, off-screen, off-camera, continued |
| **Through a device** | `(FILTERED)` `(P.A.)` `(TAPE)` | A radio, a loudspeaker, a recording |
| **Where they are** | `(O.F.)` `(INTO PHONE)` `(LOUDSPEAKER)` | Off-frame, into the receiver, over the tannoy |
| **Language** | `(SUBTITLED)` | Text must be laid over the picture |

Shift+Tab still walks back the way it came.

### The plot pop-up lists its scenes

The same rail the episodes have (§17), listing **scenes** instead: every
scene on this plot in story order, with how many beats and words are in it.
Choosing one puts what is in that scene in a box **under the arc** — who
speaks in it, what it sets up or pays off, what it is linked to — because
the arc is what the scene is being read against, and the two belong on the
same screen.

## 19a. How the writing is set: the toolbar on the writing screen

From Ken:

> Another thing that is left out is I imported some text that was italicized
> and I realized that there's no way to adjust the style of the text in the
> beats. So you need to be able to bold, italicize, or underline. and be able
> to justify it left, right, or center. Put a toolbar on the top of the beats
> screen. or passage depending on what it's called in the novels and short
> stories and instructional… And even change the color and size of the text,
> especially for novels, short stories, and instructional books. That will not
> be needed in scripts, episodic, or short form.

### 19a.1 The audit, which pays nearly all of it

Measured before a line was written:

| What he asks for | Where it already was |
| --- | --- |
| Bold, italic, underline | **Built since spec §6.** `entities/inline.ts` writes Fountain's `**bold**`, `*italic*` and `_underline_` into the text, the writing screen draws them, the print reads them, and **Ctrl/Cmd+B, I and U have put them on the selection since the beat editor was written.** |
| Ranged left, right, centre | **Stored and printed since addendum 21 §3.** `attributes.align` on the element, read by `book-plan.ts`'s own `setting()` onto the block, emitted by `blockStyle`. |
| A size | Likewise — `attributes.size`, honoured under the *As imported* face. |
| A colour | **Nothing at all.** |

So almost nothing here is a new fact about a manuscript. **What was missing is
a way in**: every one of those was written by the Word importer and reachable
by nobody, and the keys were reachable only by somebody who already knew they
were there — addendum 29 §2's lesson exactly, where *the act worked, every
test passed, and there was no way to see it was there*.

That is also why the report reads as it does. Ken imported a document, saw
italics on the page, and correctly concluded there was no way to change them:
there wasn't, unless you knew a chord nothing on the screen names.

### 19a.2 Two kinds of thing, and the line between them

**A mark is the selection's and the type is the line's.**

Bold, italic and underline go round the words a writer picked, because they
are **characters in the text** and travel with it — into Fountain, into the
eBook, into a paste. Alignment, size and colour are the **paragraph's**,
because the manuscript is a list of typed elements whose text is plain text
(spec §14): an inline colour would have to invent a mark this program's own
export formats have never heard of, and it would print into them.

That is not a limitation dressed up as a rule. It is the sentence
`entities/inline.ts` opens with, which is what keeps a project file readable,
diffable and convertible with no rich-text engine anywhere in it.

The line is **said rather than found by pressing**: a writer who picks three
words and presses **Centred** watches the whole paragraph move, and nothing
else on the screen could tell them why.

### 19a.3 It is a slot that was already there

§8c of addendum 09 took the Dictate button off the manuscript and built
`writer-tools` as *a slot, never a second control* — empty and of no height
until something is put in it. The toolbar goes in the same slot, for the same
reason: the paper holds nothing but somebody's words, and a tool of the
writing screen stands in the writing screen's chrome.

And it **draws controls and decides nothing.** Every act is one `BeatBody`
already performs: the buttons run the `toggleInline` the keys run, and the
type is `withLineType` on the element the cursor is in. **A second door onto
one act** (addendum 20 §16d), never a second answer.

The line the toolbar acts on is **remembered rather than read off the
document's focus**, because pressing a button takes focus off the writing — a
toolbar that asked *what is focused now* would find itself. That is what lets
somebody press **Centred** and then **18 pt** without clicking back into the
paragraph between them.

### 19a.4 Who set the size

`attributes.size` has meant *what the document this came from said* since the
Word importer was built, and the book honours it **only under the *As
imported* face** — under any other the book is set in one face, which is what
choosing one means.

That rule is right about an import and wrong about a writer. Word's accidental
eleven point on four hundred paragraphs has no business surviving somebody
choosing Garamond at twelve; a size they deliberately pressed **18** for on
*this* paragraph is a different thing, and dropping it would read as the
control not working.

So **one field carries the size and a second says where it came from** —
`found`'s shape (addendum 25 §2), a fact about provenance and never a status,
written by the toolbar and never by the importer. Nothing already imported
changes, which is why the whole domain suite passed with no assertion edited.

Alignment and ink get **no stamp**: alignment is honoured whatever the book is
set in, a colour has no importer behind it at all, and writing the stamp for
them would be claiming a provenance about fields that never had one.

### 19a.5 Which format gets which half

**Emphasis is every format's and the type is prose's** — the split Ken's own
sentence makes.

Bold, italic and underline are Fountain's own marks: a screenplay uses them
and the keys have worked on every format since the editor was written, so
three buttons for an act that already works everywhere cost a screenwriter
nothing and are strictly better than a chord nobody knows about.

A paragraph set in 18 point and centred is **not a screenplay** — a script's
geometry is the format's, Courier on a character grid at a fixed measure —
and a short-form board is a sheet of timings. Those controls are **absent
rather than greyed** there.

### 19a.6 An ink is chosen on one screen and read on another

The writing screen may be dark ink on white paper or white on dark depending
on the gear. The Layout room draws white paper always. The printed book **is**
white paper.

So every offered ink is a **mid-tone that reads against both**, and there is
no white and no black — white would be a paragraph that vanishes when it
prints, black is what the default already is. The swatches are drawn **on
paper** rather than on the room's own background, because what a writer judges
here is what will print.

### 19a.7 What it caught

**Writing the first test found a fault in shipped code.** `toggleInline`
wrapped the selection exactly as given, and **a double-click selects a word
and its trailing space in every browser** — so `the ` came back `*the *`,
which is precisely what the Word importer refuses when it writes emphasis
back (*the editor reads `** word**` as a stray asterisk*). It had been that
way since the editor was written and cost little while the only way in was a
key; the toolbar makes double-click-then-press the commonest gesture there
is. An empty selection is still left exactly as it is, that being somebody
asking for a pair of marks to type between.

**Driving the real room found two more.**

The writer's ink was **correct and overruled** — `.workspace.script-paper
.writer-sheet .element .ink` is four classes deep and beat it, which is
addendum 20 §9w's fault and addendum 02 §4a's before it. The fix is not more
specificity but **one rule that decides what colour a line of the manuscript
is drawn in**: `.element .ink` reads `--line-ink`, then `--sheet-ink`, then
the room's text colour, and every paper mode sets the variable instead of
setting `color` at its own depth. Four rules became one declaration.

And `--own-ink` was **already taken** by the writer's own *paper* colour — the
eighth name this project has had to step around, after `origin`→`found`,
`Standing`→`Situation`, `code`→`discount`, `LAPSE_PROMISE`, `ProjectHome`,
`labelFor`→`sectionLabel` and `SnapshotReason`→`RecoveryReason`.

**And looking at it caught the third**, which no test could: the custom colour
swatch drew a red **A** on cream standing beside **Red**, which draws a red A
on cream. Two controls a writer can only tell apart by pressing. With nothing
of their own in force it is a **spectrum** now — what a colour picker looks
like everywhere — and once there is one it wears it, because then the thing
worth showing is what they picked.

### 19a.8 Named rather than built

**The face.** `attributes.face` is the document's own family name, written by
the importer as a literal string, while the book's faces (§6a) are a short
list of keys `faceStackOf` resolves. Those are two vocabularies, and a control
that mixed them would be exactly the second answer this project removes
everywhere else — so settling them is its own piece of work, and Ken did not
ask for it here.

**An inline colour**, for §19a.2's reason: the mark would print into Fountain
and the eBook.

## 20. Editing mode

Spec §8.1 asks for grammar, spelling, punctuation and mechanics, with
actionable suggestions that preserve the writer's control and voice. What
was there was a list you scrolled. **Editing mode** is a screen you work in.

### The rules, one at a time

The rules are down the left with what each one found, errors before opinions
and the commonest first. Choosing one shows only its findings — because
working through a manuscript one rule at a time is how it is actually done:
the eye stays on one kind of mistake instead of switching between eleven of
them line by line.

Each finding shows **the line it is in with the fault marked in place** —
one you cannot see in context is one you cannot judge — and says where in
the script it is; clicking that goes there.

Three answers to each: **Fix** (only where the fix is unambiguous), **Fix
all N** for every one of that rule at once, and **Leave it**. Fixing a whole
rule applies back-to-front within each element so the earlier offsets are
still true when their turn comes.

### Saying "that is not a mistake"

Two things persist in the project, because an editor with no way to say that
is one a writer switches off entirely after the second false alarm:

- **A rule switched off** — the `×` beside it. What is off is listed, and
  goes back on from the same place.
- **A word allowed** — "It's a word", on a suspected typo. Said once, never
  asked again. The cast are never asked about at all.

### What it now checks

Beyond the mechanics and style it already had:

| | |
| --- | --- |
| **Punctuation** | A space before punctuation · doubled punctuation (an ellipsis is three dots and is not a mistake) · a straight quote where the manuscript is otherwise curly · a hyphen doing an em dash's job, outside sluglines |
| **Spelling** | The misspellings a keyboard actually makes · `could of` for `could have` · **a word used once that is one keystroke from one used often** |
| **Shape** | A speech with no cue above it · a cue with nothing under it · a slugline that does not say when · a parenthetical doing action's work · a wall of action |

The typo check is the closest thing to a spell-check that can be honest
without shipping a dictionary: it knows nothing about English, only about
what this writer actually writes. A word appearing once, four letters or
more, one edit from a word this manuscript uses three times or more, is
almost always a slip. **One edit includes a transposition** — `lantren` for
`lantern` is two substitutions by the textbook measure and one slip in life.
Inflections are not typos, and neither are the cast's names.

Everything deterministic still runs locally: it costs nothing, works on a
ptrack, and gives the same answer twice.

## 21. The structural pass

Spec §8.2 asks for an interactive structural review: each scene read as a
story in miniature, the setups and threads and arcs checked, weak or
repetitive or non-turning scenes surfaced, and nothing silently rewritten.
What was there was the deterministic half — length, cast movement,
obligations outstanding. This is the rest.

### The grid

**The Story Grid's question, asked of every scene and answered by the
writer**: what is at stake, which way does it move, where does it turn, why
is the scene in the script. It is a table, one row per scene, typed straight
into.

The structural read proposes an answer; **this is the writer's**, and it is
the one the checks read. That matters because the AI pass needs signing in
and a key: a writer on a ptrack can still work the grid, and everything built
on it still works.

Empty is the honest starting state. **An unanswered question is not the same
as "nothing changes"**, and nothing here guesses: a scene nobody has read is
never reported as flat.

What the grid then makes possible:

| | |
| --- | --- |
| **A scene that does not move** | Marked flat by the writer. The one thing in the grid that is a finding in its own right, and the "non-turning scene" §8.2 asks for — grounded in the writer's judgement rather than guessed from word counts |
| **A run all going the same way** | Three or more consecutive scenes moving up, or down. A story with one gear reads as one long scene |
| **Nothing read yet** | Said once, on a script long enough for it to matter |

### The shape

Where the act markers actually fall, as a share of the finished pages — the
most useful structural number a screenwriter looks at, and one nobody reads
off a page count by eye. Drawn as a bar, and queried when an act is under a
eighth or over half of the script. A three-act shape usually runs about a
quarter, a half, a quarter; that is a convention, so it asks rather than
blocks.

A long script with no acts marked at all is worth saying once: where the
acts break is the first thing a reader feels and the last thing that can be
fixed cheaply.

### Who is where

Every character across the story as a track of ticks, busiest first. **Not a
judgement — a map.** A character who leaves for forty pages may be doing it
on purpose, and the only useful thing is to show the shape and let the
writer look at it. A gap long enough to notice is raised separately, naming
the scene it starts after.

### Threads

Where each plot runs, and two things worth saying about one: a thread that
**happens once** is an idea rather than a thread, and a thread that
**stops before the story does** either resolved or will be missed.

### Repetition

Two consecutive scenes with the same cast in the same place are usually one
scene, or want something between them.

Nothing in this pass mutates the project, and it never claims to know
whether a scene turns on its own.

### The read

The other half of the grid: **Read scene** sends one scene's text to
vc-writer.com, which asks a model the same four questions and sends back an
answer. It is a proposal, and it stays labelled as one.

Where it runs is the point. The key lives on the server, never in an
installer, so what leaves the machine is the scene the writer asked to have
read and nothing else — no project, no research, no other scene. The desktop
sends its session token; the browser preview is already behind the
administrator gate on the same origin, so its cookie is enough.

Three things have to be true before the button is live — the deployment has
a key, this copy is signed in, and the account holds a licence — and the
button says which one is missing rather than failing after the click.
Administrators are entitled without a licence row: nobody sold Ken a copy
of his own application, and a feature the people who build it cannot try is
a feature nobody checks. It is a spending limit, not a noise limit, so it is
counted per account rather than per address.

**The read is kept on the scene, dated, and syncs.** A read costs real
money; paying twice to see it twice would be a poor bargain, and the reading
the writer argued with belongs beside the answer they settled on. Two
buttons close it: *Take this as mine* copies the three questions the read
answers into the grid — which way it moves, where it turns, what it is for —
and leaves what is at stake and what is being fought over alone, because
those are the writer's and the read is not asked for them. *Discard* forgets
the reading and leaves anything already accepted standing.

## 22. Keyboard

In addition to §5's reordering keys and §6's writing keys:

| Key | Action |
| --- | --- |
| `Ctrl/Cmd+Shift+F` | Focus mode |
| `Ctrl/Cmd+Alt+I` | Show/hide the inspector (I for inspector; `Ctrl+Shift+I` is Chromium's developer tools on Windows and Linux, and `Ctrl/Cmd+Shift+P` is *Export PDF…*) |
| `Ctrl/Cmd+Shift+L` | Show/hide the master timeline |
| `Alt+PageUp` / `Alt+PageDown` | Select the previous/next beat in story order |

Every control on the timeline is a focusable element with an accessible
name; the reorder keys work from the same elements that drag (§16).

## 23. Preferences

A gear on the title bar opens Preferences. These are kept on the machine,
not in the project file — a collaborator opening the file must not inherit
anyone's colours — alongside the layout preferences of §3.

- **Colour scheme.** Six: *Gold*, the brand as `docs/brand.md` defines it
  and the default; *Graphite*, editing-room greys with a warm accent;
  *Slate*, cool blue-grey with a sky accent; *Parchment*, a light interface;
  and §23a's two, *Green* and *Cobalt*. A scheme is a set of values for the
  stylesheet's tokens and nothing more: geometry, type and behaviour do not
  change between them.
- **Script on paper.** On by default: the Script is drawn as a white sheet
  with black text under any scheme, because a page is what writers look at
  and a dark page is a strain over a long day. Off, the Script follows the
  scheme.

## 23a. Two more schemes, from two screenshots

From Ken, with a picture of each and one instruction: *add these two colour
schemes to the preferences. One we'll call green and the other one name it
whatever.* So **Green** and **Cobalt**.

### Measured rather than matched by eye

A scheme is eleven token values, so this is additive and the only question is
what the eleven are. Both pictures were sampled:

| | Green (his dashboard) | Cobalt (Causality) |
| --- | --- | --- |
| Page | `#f5f6f8` | `#1b1b1d` |
| Panel | `#ffffff` | `#252527` |
| Raised | `#eceef2` | `#3d3d3d` |
| Rules | `#dfe2e8` | `#4a4a4e` |
| The colour | `#3fb950` | `#0075f8`, `#2579b1` |
| Type | `#1b1f27` | `#f0f1f2` |
| Beside it | `#5f6877` | `#939393` |

### The three accent tokens are a shape, not three shades

The one thing a screenshot cannot say is **which** green goes in which token,
and getting it wrong is invisible. The names are the brand's and the meaning
is the stylesheet's: `--gold` is the accent as **type**, `--gold-bright` is
the most **emphatic** against the surface, and `--gold-deep` is the accent as
a **fill or an edge** (`background`, `border-color`). So on a dark scheme
bright is lighter and deep is darker, and **on a light one that inverts** —
Parchment's `goldBright` is its *darkest* bronze, because what is emphatic on
cream is dark.

Which decides the green. `#3fb950` is lovely as a pill and reads at **2.5:1**
as text on white, so it is the **fill** — the pills and card edges his
reference draws with it — and the darker greens carry the words: `#1a7f37` at
5.1:1 and `#116329` at 7.4:1. A scheme that read the names literally would
have printed its most important words at its lowest contrast and **nothing
would have failed**, which is why the rule is now asserted over *every*
scheme by luminance rather than left in a comment.

### Two things the pictures asked for and did not get

**Green's panel is lighter than its ink**, which is the only scheme where that
is true — a white card on a grey page, which is what the reference draws and
the opposite of Parchment's cream-on-cream. Kept, because it is his picture.

**Cobalt's blue title bar is deliberately not reproduced.** A scheme is eleven
tokens; the bar is `--panel` like every other surface, and painting one
element to match a screenshot would be a twelfth token nothing else could
read. Cobalt takes the charcoal and the saturated blue and leaves the chrome
the program's own.

### And it found a fault only looking could find

Driving Green showed the preview strip at the foot still gold on a white
page — because `preview.tsx` wrote `#a3946f`, `#c9a45c`, `#3a3018` and
`#8a6f2f` into its own stylesheet, which are **literally Gold's `muted`,
`gold`, `border` and `goldDeep`**. A surface keeping its own copy of a colour
is this project's oldest fault, and this one is invisible under the scheme it
was copied from. It reads the tokens now.

Three nearby literals are **correct and were left**: the logo's gradient (a
logo is a logo, and `docs/brand.md` owns it), the `:root` block in
`styles.css` (that *is* Gold's definition, which `applyScheme` overrides
inline), and the beat and folder colour pickers' `#c9a45c` default — a beat's
colour is a **document** colour that travels in the project and is drawn for
every reader, so it must not change because somebody switched scheme.

## 24. Later

Named so that nobody mistakes their absence for an oversight:

- Causal links between beats ("must be caused", "create cause"). The
  Threads view draws and edits §7.4 links between beats; a link that
  *means* "this must happen before that", with rules the timeline enforces,
  is a later addendum.
- Character tracks on the timeline itself. The Threads view has a row per
  character; a track per character among the plot tracks is a later addendum.
- Timing in minutes. Pages are the industry's unit and the ruler uses them.

## 25. Acceptance

- The Script shows every beat of the fixture project in print order, and
  typing in the third beat changes the third beat and nothing else.
- Selecting a beat on the timeline scrolls the Script to it and moves the
  playhead; putting the cursor in a beat in the Script highlights it on the
  timeline and fills the inspector.
- A setup in scene 1 paid off in scene 4 draws a curve from block 1 to
  block 4 on the links track; an unpaid setup draws a dashed one.
- A scene moved from the main plot to a subplot keeps its story position and
  its beats; the Preview page prints in the same order as the Script.
- A format-1 project opens with its scenes in the order it printed before.
- The `+ Scene` and `+ Beat` controls add after the selection, and the new
  item is selected and its title focused for typing.
- Every reorder is possible with the keyboard alone.
- Dragging the Script's strip onto the plot tracks puts each in the other's
  place, and the same move is available from the strip's menu without a
  mouse. A remembered arrangement that is not a permutation of the four
  sections falls back to the default rather than losing one.
- Taking the Script out of the workspace closes its column: the stage grows
  from 1193 to the full 1600 of a 1600-wide window, and Research is still in
  the title bar. The chip there puts the Script back where it was.
- A beat opened in a window of its own shows the workspace's beat; typing in
  it changes the workspace's project, and renaming the beat in the workspace
  changes what the window shows. Neither window holds a copy.
- A window and the workspace editing the same beat at the same moment keep
  both edits.
- The writing screen's page measures 8½ by 11 inches at 100%, with an inch
  and a half at the left, and its column wraps where the paginator wraps.
- A marker is drawn on the Timeline & Viewer at the point it marks, in a row
  of its own, and clicking it opens what hangs off it: a chapter page to
  design in a book, notes in a script.
- Changing the numbering from one marker changes them all, and a short story
  starts in Roman numerals without being asked.
- Switching a chapter page on adds one printed page and leaves every line of
  the manuscript on the page it was on; switching it off again keeps what was
  designed on it.
- The Script's gear carries the paper, the ink, the typeface and the display
  switches, and the page takes the writer's colours without the paper
  preference overriding them.
- The menu bar names File, Editor, Reports and Window; choosing an item runs it, a
  ticked Window item is a section that is out, and an accelerator works with
  the cursor anywhere — except where a native menu owns it, where the bar
  stands down rather than handling the keystroke twice.
- A search for a word that appears in two beats finds both, in reading order;
  stepping to the second selects its beat; Replace changes the one in hand
  and Replace all says how many it changed.
- The Script in **Pages** draws one sheet per printed page, each laid out at
  8½ by 11 whatever size it is shown at, and a beat that runs over the leaf
  appears on both sheets with every one of its elements on the page exactly
  once — and still typed into.
- The opening screen offers a series and a short-form piece beside the other
  four, and a series project's markers are episodes numbered `1, 2, 3`.
- The first keystroke into the manuscript opens a sitting; a keystroke that
  lands on the page rather than in a field does not. A minute of continued
  typing moves that sitting forward rather than starting a second one.
- The writing log shows a row for each day worked, opening to the sittings
  inside it with the hours each ran, and a day that lost words shows the
  loss.
- A series' Research → Characters shows main, recurring and minor headings;
  a screenplay's shows main and minor. Removing a heading leaves the people
  under it in the project, unfiled.
- Starting an episode adds one scene with one empty beat at the end of the
  story, numbers itself by its position, carries the cast that was ticked and
  none of the previous episode's text, and the workspace goes to it.
- The rail lists every episode with its number, name, size and cast, marks
  the one being written in, and gives up its room to the inspector when shut.
- The names offered while a character cue is typed lead with this episode's
  cast, in heading order.
- A Final Draft document imports with every line the type Final Draft gave
  it, its italics intact, and its dual pairs still paired.
- A screenplay printed to PDF by VC Writer and imported back comes in with
  the same scenes in the same order, the same cast with the same speech
  counts, and no warnings — the title page read as a title page, not as
  three characters who speak once.
- The import dialog shows the scenes, the cast, the locations and every
  warning before it makes anything, and the project it makes arrives
  unsaved.
- A printed page carries the manuscript and nothing else: no date, no time,
  no file name, no browser page numbers in any corner.
- Scene numbers appear in both margins and change not one character of the
  paginated text; the summary and the beat label print under the slugline,
  in that order, and only when asked for.
- A new draft clears the beat and keeps the last one whole under its name;
  switching back and forth loses neither. `Start from a copy` keeps the text.
- Compare sets two drafts side by side, the screen widens to hold them, and
  the one being read cannot be typed in.
- Nothing draws a box around the line being written.
- Tab beside a character's name offers the extensions with their full terms;
  choosing one marks the cue and swaps any mark already there; the Tab after
  that goes to a parenthetical, and Tab in dialogue goes to one too.
- The plot pop-up lists its scenes and opens one to its cast, its promises
  and its links, under the arc.
- Editing mode lists the rules with what each found; choosing one shows only
  its findings, each with its line and the fault marked in it, and Fix all
  fixes every one of that rule without disturbing another's.
- A rule switched off stays off for the project and can be put back; a word
  allowed is never raised again.
- `lantren` beside three `lantern`s is caught; `stairs` beside three
  `stair`s is not, and neither is a character's name.
- The grid is typed straight into and kept on the scene; answering one
  question does not wipe out another's answer, and it survives a sync.
- A scene marked flat is raised as blocking; a scene nobody has read is
  never reported as flat.
- The act bar shows what each act encloses and the shares add to the whole;
  an act under an eighth or over half of the pages is queried.
- Renderer and domain tests cover the above; a screenshot of the fixture at
  1440×900 and at 1100×700 is reviewed before the change ships.

---

## §4e Two axes, and the viewer a book does not have

From Ken, in four messages over one sitting at the board:

> In the main timeline view, under the novels, you don't need the timeline in
> viewer. But also the zoom zooms it to very, very small. But doesn't zoom it
> out at all. So you can't read any of the text… it should zoom fat and also
> zoom flat… since we won't have the timeline in viewer, we'll have the room.

> we need a vertical zoom for the chapter lanes. basically it'll just keep
> building the beats, the sections, the subsections down for each chapter. **It
> won't wrap**

> The Zoom feature needs to be corrected in all of them. I just tech checked
> the stage play, and it does the same thing.

> The divider between the top and the bottom section… I would like by default
> it to start in the center, not pushed up towards the top.

### §4e.1 The zoom, measured

Driven on a fresh novel at 1440×900, the board carried **two sliders of
`4–240`, sitting at `160` and `180`**.

That is the whole report. From 160 the left of the slider runs **forty times
smaller** and the right **barely half as big again** — *zooms it to very, very
small, but doesn't zoom it out at all*, exactly. **A range is not a range when
one end is where you already are.**

And §4d's reason for 240 was **protecting the wrong thing**. Its argument was
that past there *the block is stretched beyond what its beats need and the
extra is white* — which is about **beats**, and a beat already has its own
guard: `BEAT_CHIP_MAX` caps a chip at 180 pixels however wide the block is,
which §4d itself added after measuring a single beat at 2,089 pixels across. So
the cap on the whole axis was belt and braces, and what it cost is the only end
a writer reads words at.

`ZOOM_CEILING` is **600**. It is one constant in the domain, so the screenplay,
the stage play, the series, the novel and the book are corrected together —
which is what *check all the modules* asks for, and the reason §4d gave for
having one control rather than a slider per board.

### §4e.2 Beats build down, and never wrap

The second axis is the one that did not exist. Beats stacked
`DEFAULT_BEATS_PER_COLUMN` deep — five — and then **started a second column
beside the first**, and the column was paid for in **width**: `beatsWidth` added
132 pixels for each column past the first, so a chapter of twelve beats drew
three times wider than its pages and pushed every track under it out to match.

**A lane grows down, never across.** Wrapping is **gone rather than made
optional**: a block's width is its pages and nothing else, which is what lines
the tracks up by story position at all. `LANE_FLOOR`, `LANE_CEILING` and
`clampLane` are the vertical twin of `pixelsPerPage` — how tall a beat is
drawn — and `laneCarriesWords` asks of the height what `beatsAreChips` asks of
the width, **read off the drawn size rather than off the slider**, because what
a beat can say is a fact about the box it is in.

The two together are Ken's *zoom fat and zoom flat*.

**The preference goes with it.** *Preferences ▸ Tracks ▸ Cards before a new
column* set a number the board no longer reads, which is the fault `columns` on
a part's style was taken out for (addendum 20 §17). How tall a lane is drawn is
a **zoom**, and it belongs on the board beside the one that says how wide, not
in a dialog on another screen.

### §4e.3 A book has no timeline viewer

Measured: on a novel the viewer took **295 pixels of an 824-pixel stage**, over
a third of the room, to draw a second picture of an axis the plot tracks already
draw. The viewer is the overview of a **script** — where a scene is a page or
two and forty of them are a shape worth standing back from; a novel's spans are
chapters.

**It is read off the format rather than stored**, and that is what makes it
reach anybody: the arrangement is per machine, so changing a default would have
reached nobody who had already opened the program — §8a's own fault, which that
section had to mint `panes2` to escape. And it names the **pane** rather than a
slot, so a writer who has swapped the sections still loses the viewer and keeps
their tracks.

### §4e.4 The stage opens on the middle

`0.58` was §8a saying the tracks are the surface and the viewer the summary.
That is true and is not worth a screen that opens lopsided — and on a book there
is no viewer under it at all now, so the number only ever spoke about a script.
It is **0.5**, under a **new key** (`stageSplit`) for §8a's own stated reason:
every machine that has opened the workspace has `tracksHeight` written with the
old number, and for nearly all of them that was not a choice but what they were
handed.

### §4e.5 Driven

At 1440×900:

| | novel | stage play |
| --- | --- | --- |
| stage top | **1073 × 824** | 1073 × 450 |
| the viewer under it | **absent** | 1073 × 367 |
| zoom | 4–600 | 4–600 |
| lane zoom | 6–44 at 22 | 6–44 at 22 |
| beats | one column, 22px a row | one column, 22px a row |

### §4e.6 What is pinned, and how

`timeline-axes.test.tsx` reads the **source**, which is `late-module`'s idiom
and the right one here because **both rules fail by something being absent** — a
wrapped column that comes back, a viewer drawn on a book — and absence looks
exactly like the change never having been made. One assertion pinned §4d's
ceiling and is **rewritten rather than worked around**; what it asserts now is
the **shape of the range** rather than a number, so the next correction to it
does not have to edit a test about something else.


### §4f Beats that fit their scene, and widen

From Ken, with two pictures of the plot tracks: *when you zoom up and down,
it starts to overlap the beats, but it's not fitting the box for the scene. So
it should fit the box. … we need to be able to drag the beat out wider to read
it. There's plenty of room in the scene to do it.*

**The overlap.** §4e gave the lane a floor of 6 pixels and wrote
`laneCarriesWords` (14 pixels and up) for exactly this question, but the plot
tracks never asked it. So a 6-pixel row kept its 12-pixel title, and the
titles ran over each other. Now:
- **A lane too short for words draws ticks**, the same answer a scene too
  narrow for them already got.
- **Between 14 and 22 pixels the row's type shrinks with it**, padding first,
  so a title never spills into the one below.
- The scene's own head is still decided by its width alone, so a short lane
  never hides a chapter's name.

**The width.** §4d capped a beat at 180 pixels (`BEAT_CHIP_MAX`) because one
chip filling a chapter at full zoom was 2,089 pixels of nothing. The cap was a
constant, so a long title stayed cut off however much room its scene had. Now
180 is the default:
- A **grip on the beat column's right edge** drags the width, live, from 90
  up to 1,200 pixels (`clampBeatWidth`).
- **The scene is the limit.** The column is `min(--beat-w, 100%)`, so beats
  fill a narrower scene and never run past its box.
- **One width for the board**, kept as a preference beside the lane height,
  so the beats stay lined up down the tracks, in the main window and a
  popped-out one alike. A double-click on the grip goes back to 180.

**Driven** in Chromium against the built preview: three chapters of eighteen
long-titled beats, the page zoom at its top.
- At lane 22: names read.
- At lane 16: smaller type, no overlap.
- At lane 8: ticks.
- Dragging the grip took the first scenes' beats from 180 to 295 pixels, and a
  drag far past the edge stopped at the 297-pixel scene.

---

## An even zoom, and a right-click menu over writing

### The zoom scales sections and beats together

From Ken: *the zoom is still wonky and zooms sections and beats unevenly.*

**What was wrong.** A scene was as wide as its pages, and a beat chip was
the writer's width cut down to whatever room its scene had. A section with
writing in it was wide and its chips read *1.1.1 You want to…*. An unwritten
section beside it was half a page wide, and its chips were squeezed to
*1…*. The board drew two sizes of the same thing.

**Now** (`chipWidthAt`, `blockWidthAt` in `timeline-view.ts`):

- **Chips scale with the zoom and are the same width in every scene.** At
  the board's starting zoom (`CHIP_FULL_ZOOM`, 160) and above, a chip is
  the width the writer set. Below that it shrinks in proportion.
- **A scene is never narrower than one column of its chips** while chips are
  drawn. A longer scene is still wider, because pages are the axis.
- **Once a chip is too narrow to read** (`BEAT_CHIP_MIN`), every scene's
  beats become ticks at once. Each scene then takes its page width alone,
  which is what still lets *Fit* draw the whole book.
- **Dragging the chip width.** The drag stores the width at the starting
  zoom, so a chip dragged while zoomed out follows the pointer.

### Right-clicking writing

From Ken: *in beat or subsection when writing, the spell check catches
mistakes, but there should be a right-click menu like standard in writing
software, with a suggestion and other standard menu options.*

**What was wrong.** Electron shows no right-click menu of its own, so a
right-click in a note, a title or the word processor did nothing.

**Every text field** in every window now has a standard menu
(`main/edit-menu.ts`). For a misspelled word it lists the spelling
suggestions and Add to Dictionary. After that come Undo, Redo, Cut, Copy,
Paste and Select All.

**The beat editor** draws its own menu, with the splits and *Make this a
character moment*. That menu now starts with the same items:

- **Spelling.** The suggestions for the word under the pointer, and Add to
  Dictionary. These are asked through `window.vcwriter.spelling`, which uses
  the page's spellchecker and the session's dictionary.
- **Editing.** Cut, Copy, Paste and Select All, made through `wordAt` and
  `replaceRange` in `writing-edit.ts`.
- **In the browser preview** there is no spellchecker to ask, so the
  spelling items are absent there. The editing items still work.

### Read back: Daniel by default, and the script lit as it is read

From Ken: *the voices are just terrible. Let's make Daniel the British male the
default voice since he's the best one. Also, you need to be able to see the
script or manuscript as you're listening… and it needs to highlight as it's
reading so you can follow along and find your errors.*

- **The default voice** is `preferredDefaultVoice`. It picks Daniel where the
  computer has him (macOS ships him), otherwise a British English male, then
  any British English voice, then the system's own default. It reads the
  narrator and anyone without a voice of their own. The voice choosers name
  it, as *Default voice — Daniel*.
- **The script is shown while it plays**, on a page. Narration runs full
  width; dialogue is set in from the margins, with the speaker's name above
  it. A book is set in a serif face and a script in Courier.
- **What is being read is lit.** The current line is highlighted and scrolled
  into view. Inside it, the word being spoken is marked from the speech
  engine's word events (`onboundary`). Clicking any line reads from there.

### The bottom bar, Exit, Read back over the page, centred zooms, the track in the outline

From Ken, on the screenplay and every module:

- **Exit, plainly.** Every room (Outliner, Research, Sculptor, Layout, the
  Note Sorter, the narrative map) has a labelled **Exit** button pinned to
  the top-right corner of its bar, in place of the little × that wrapped into
  the middle of the bar.
- **The rooms are on the bottom bar in every view.** Research, Sculptor,
  Outliner and Focus are there, plus Layout on a book and Narrative on a
  game, to the right of the pages. Before, they were reachable only from the
  Write page's title bar, which now leaves them out. Focus takes the writer
  to the page. **Account and Recovery** left the bar for the File menu
  (`file.account`, `file.recovery`).
- **The Note Sorter is part of Research.** From Ken: *the note sorter is
  redundant… incorporate it into the research section*. It is no longer a
  room button of its own; Research's side menu reaches it, under Import.
  Bringing its page-and-highlight features into Research's own screen is the
  remaining step.
- **Read back floats over the main screen** (`ReadBackDialog`). The bar's
  *Read back* opens and closes a box that can be moved by its bar. It is not
  modal, so the script behind it can still be read and edited. Closing it
  stops the reading.
- **The zooms are centred on the default view** (`sliderAt`, `valueAt`). Each
  slider's left half runs from a readable floor to the default, and its right
  half from the default to the ceiling, so the default is always the middle.
  A double-click on a slider returns to the default. The defaults are now the
  view Ken pointed at: 400 pixels a page on the tracks
  (`TRACK_ZOOM_DEFAULT`), 360 on the viewer, and 36 on Down
  (`LANE_DEFAULT`). The ceiling rose to 1200 so the right half stretches.
  *Fit* may still go below the slider's floor.
- **What is in the track is in the outline** (`adoptScriptIntoOutline`). When
  a scene or beat is added in the track and the project has an outline, every
  section and subsection that no row is bound to gets a row, bound and green:
  a beat under its scene's row, a scene under the chapter it falls in. Then
  the outline is put in the track's order, chapter rows included.

## The bottom bar works from everywhere (November 2026)

From Ken: *when I'm in the outliner screen, none of the bottom buttons works…
there's multiple buttons for the same thing… on the research page the
buttons at the bottom for navigation disappear. Those need to be on every
page.*

- **Rooms are drawn over whichever page is showing.** Research, Sculptor,
  Outliner, Layout, the narrative map and the Note Sorter used to be drawn
  only inside the Write page. On a book's Outline page a room button set its
  room open and nothing showed it, so the buttons seemed dead. Now the same
  room layer is drawn on every page (`roomLayer` in `App.tsx`).
- **The bar is always reachable.** Rooms stop at the bar's top edge
  (`.workspace.with-page-bar` gives them `bottom: 38px`). Research was a
  native modal dialog, which covers the window and makes everything else
  unclickable; it is now a room like the others (`.research-room`).
- **One room at a time.** A room button closes whatever room is open and
  opens its own over the current page. A page button (Home, Write, Preview,
  Editors, Outline) closes the open room and shows that page. Focus closes
  rooms too. The open room's button is lit.
- **No duplicates.** A book's Outliner *is* its Outline page, so the bar no
  longer carries a second *Outliner* button for books. *Links* opened the
  same Research room as *Research*; it is off the bar, and *Links & threads*
  is the first entry in Research's own list.

## Preview shows the pages that will print (November 2026)

From Ken: *I'm not sure what the preview screen is for. When you hit the
preview screen, even though there's stuff written, it doesn't show anything.*

- Preview is the manuscript as it will print: the same pages as Print and
  Export PDF, made from what is written on the Write page. A line under the
  toolbar now says so.
- It opens on the **whole** book or script. It used to open on the selected
  section whenever one was selected, and a selected section with nothing in it
  showed one blank page.
- When there is nothing to print it says why: the manuscript is empty (and,
  where the Outliner holds notes, that notes are plans until they are on the
  track and written), with **Go to Write**. On *This section* with nothing in
  it, it offers **Show the whole book**.
- A book's printed pages carry its numbered section and subsection headings in
  Title Case, as the Write page shows them, honouring each heading's on/off
  switch (`unitElements` in `pagination.ts`, so Print and Export PDF match).

## Spelling and the thesaurus on every right-click (November 2026)

From Ken: *when you right click, it should give you suggestions, thesaurus,
and all that, just like the word processor… And this needs to be across every
module.*

- **Why it failed.** The Write page's menu asked Electron's in-page checker
  (`webFrame.isWordMisspelled`), which only has a dictionary where Electron
  uses Hunspell. On macOS and Windows the underline comes from the operating
  system, so the menu was told every word was fine and offered nothing.
- **Now** every menu reads the program's own dictionary (`spelling.ts`): the
  English Hunspell dictionary (dictionary-en, MIT/BSD) through `nspell`, and a
  thesaurus built from Moby Thesaurus II (public domain), sixteen synonyms a
  word ranked by closeness (`scripts/build-thesaurus.mjs`). Same on every
  platform and in the browser preview; the thesaurus loads after start-up.
- **One menu for every text field in every module** (`TextMenu`): a misspelled
  word offers suggestions, Add to Dictionary and Ignore; a word spelled right
  offers *Synonyms for "…"*; then Undo, Redo, Cut, Copy, Paste and Select All.
  The word is the one under the pointer (a right-click does not move the caret
  on Windows), or the selection when the pointer is in it. Choosing one types
  it in place, so the field's own undo has it.
- Screens with their own menu (the Write page, cards, timeline beats) handle
  the right-click first; the Write page puts the same spelling and synonyms at
  the top of its menu.
- The cast's and places' names count as words; words added go to the writer's
  list on this machine and to the operating system's dictionary. On Windows and
  Linux the underline's language is set to the system's English, or US
  English.

## The continuous page is a sheet of paper

From Ken, 7 November: *the script or manuscript on the left … needs to be a
little wider, like a regular 8.5 by 11 sheet of paper. On the screen they
look smashed … in all the modules, a standard width for the text height, so
it looks like it actually would if you were going to print it out.*

- **The continuous view is laid out on a sheet.** It used to be a column of
  14px type wrapped to whatever width the column happened to be, so a
  60-character action line broke early and the page looked squeezed. Now the
  manuscript is drawn on an 8½-inch sheet with the print margins (1½ inches
  at the left, 1 inch elsewhere) in 12pt type, where each element's width in
  characters is its width in inches. The whole sheet is then scaled to the
  column, the way the page view's stack always was (`sheet-frame` /
  `sheet-paper` in `StoryView.tsx`). Every line turns where it turns on
  paper. It runs on without page breaks; that is what keeps it continuous.
- **Print spacing on both views.** The page view's rules (six lines to the
  inch, one blank line between blocks, none inside a speech) now apply to the
  continuous sheet as well. A manuscript (`PROSE_LAYOUT`) is double spaced
  with run-on paragraphs, so prose sheets on both views draw it that way.
  The paginator has always counted it so; the screen had not shown it.
- **The column starts wider**: 40% of the window instead of 25%, so the page
  is readable without dragging. It is stored under a new key
  (`scriptColumnWidth`) so the wider start reaches every install once; the
  divider still moves it.
- Every screenshot (`apps/web/scripts/shots`) was retaken with the new page.

## Spelling: both checkers, every right-click

From Ken, 7 November: *the spell checker catches misspellings but does not
give you the standard right click menu to change out the word. This needs to
be standard everywhere in the program in all modules.*

- **The cause.** In the desktop app the red underline is drawn by the
  operating system's spellchecker, but the program's right-click menu asked
  only the bundled dictionary (nspell). Where the two disagreed, the word was
  underlined and the menu had no replacement for it. The browser preview,
  where the bundled dictionary does both jobs, never showed the fault.
- **The fix, in one place.** `checkWord` (`spelling.ts`) feeds every
  right-click menu in the program: the program-wide `TextMenu`, the Write
  page's own menu and the word processor's. It now also asks the system's
  checker through the preload (`window.vcwriter.spelling.check`, Electron's
  `webFrame`). A word either checker marks is misspelled. The suggestions are
  the system's first, then the bundled dictionary's, each once, up to eight.
- **Ignore and Add to Dictionary quiet both.** A word ignored this session,
  added to the dictionary, or one of the project's own names (the cast, the
  places) is no longer asked of the system's checker either, so it stops
  being offered for correction everywhere at once.
- Where the program's menu does not take a right-click at all, the main
  process's native menu (`attachEditMenu`) still offers the system's
  suggestions, as before.

## Research's side menu: features as buttons

From Ken: *import, the note sorter, graphics, links, themes and motifs —
these all need to be buttons, colorized so they look different, because
these are main features; they look like they're part of the outline and the
folder structure.* The *Also* group is now **Features**. Each entry is a
button with a filled face, a rounded border and its own colour:

| Feature | Colour |
| --- | --- |
| Import | blue |
| Note Sorter | orange |
| Graphics | magenta |
| Plots | red |
| Setups & payoffs | gold |
| Locations | teal |
| Links | sky |
| Themes & motifs | violet |
| Mobile App | green |
| Character map | pink |
| Character review | olive |

Each count sits in a pill. The open feature takes a ring of its colour.
- **Features first, and pinned** (from Ken: *put the new color-coded features
  in the research at the top, with another section for whether the research
  was used or not, and then all the categories underneath that, and you can
  scroll down for those*). The side menu now runs Features, then the
  *Everything* views (all research, not yet used, sorted, used, put away),
  then the Character Creator, the folders and the Graveyard. Features stay
  pinned at the top (`research-features-pane`, sticky) while the rest
  scrolls under them.

## Colour schemes: the rooms writers know, and nothing washed out

From Ken, 7 November: *add color schemes from popular programs so people can
work how they are used to — MS Word (the document module already has this),
Final Draft, and the regular Windows color scheme. Remove Cobalt, and punch
up the contrast in the others: they seem faded, which is hard on the eyes …
the colors are not bold and the blacks are faded. Remove Graphite, too
similar to the gold VC look. Keep Slate, Parchment and Green but no faded
colors, more contrast with dark blacks and bolder color.*

The schemes (`themes.ts`), in the order Preferences lists them:

| Scheme | Look |
| --- | --- |
| **Gold** | the VC Writer look, with deeper blacks and a brighter gold and text |
| **Final Draft style** (new) | grey working chrome round a white page, deep blue accents |
| **Windows style** (new) | white and light grey, black type, Windows blue (`#0078d4`) |
| **Slate** | near-black blue, a vivid sky accent, near-white type |
| **Parchment** | cream, near-black type, a strong bronze |
| **Green** | white cards on grey, black type, a bold green |

- **Removed: Cobalt and Graphite.** A saved choice of either falls back to
  Gold.
- **Contrast is tested, for every scheme**, in `preferences.test.tsx`:
  - body text at least 7:1 on the ink and on a panel
  - secondary text and the accent at least 4.5:1 on a panel

  The earlier test that bright is emphatic and deep is a fill still holds for
  all of them.
- **The outline's tier colours** take deeper variants on the four light
  schemes, so chapters, sections and subsections read on white and cream.
- The word processor keeps its own Word-style look whatever the scheme.

### Blue Standard, and black type on the light schemes

From Ken, 11 November: *add a color scheme that matches MS Word and call it
blue standard … make the existing parchment and green with bold non-faded
colors and dark black text, not light, shaded or grey.*

| Scheme | Look |
| --- | --- |
| **Blue Standard** (new, after Windows style) | Word's room: grey canvas `#f3f2f1`, white panes, light blue selection, Word blue `#185abd`, black type |
| **Parchment** | rich cream and tan surfaces, a deeper bronze, black type |
| **Green** | white cards on a green ground with green panels and edges, a bold green, black type |

- On all three, body text is `#000000` and the secondary text is `#1a1a1a`
  rather than a grey; the test asks it of them.
- Disabled buttons still dim, so they read as unavailable, and printed sheets
  keep their own greys on white paper.
- Cobalt and Graphite were already removed (above); a copy of VC Writer that
  still lists them predates 7 November and is cured by updating.

## The script scrolls to its ends (November 2026)

From Ken, 11 November: *if you are farther down in the story, the manuscript
scroll bar doesn't go all the way to the top of the script.* The continuous
script and the page view are scaled sheets inside a frame that clips them.
With `overflow: hidden`, bringing a beat into view (choosing it on the track)
also scrolled that frame inside itself — 4,925 pixels in a 30-section test
book — where the scroll bar could not reach, so the top of the book was lost
until the window was reopened. Both frames are `overflow: clip`, which draws
the same and cannot be scrolled; measured again, the frame stays at 0 and the
scroll bar alone moves.

## The script and the track go to each other (November 2026)

From Ken, 11 November: *when you select a section or any part of text over
there, it goes directly to the beat or the section in the track view, and
vice versa.*

- **From the script:** a press anywhere in a subsection's writing chooses it,
  and a press on a section's heading chooses its first subsection. The track
  scrolls the chosen beat (or, failing that, its section block,
  `data-unit-block`) into its view — that scroller only, never the page around
  it — and moves nothing when it is already in sight. A section chosen on the
  track earlier no longer overrides the beat chosen in the script. The script
  itself stays put: a choice made by pressing in it does not re-centre it.
- **From the track:** choosing a beat scrolls the script to it, as before.

Driven in a 30-section book: pressing in section 27's words brought *Sub 27*
into the track's view with the script still; choosing *Sub 3* on the track
brought it into the script's.

## The writing screen: Notes, markup notes, and Go (November 2026)

From Ken, 13 November, with two screenshots: *in the beat screen or section
screen… when you hit notes, it just moves the main screen over. I'm not sure
if there's a purpose for that. If there is, explain it to me. If not, fix
that.*

**Notes.** The button opened the older *Planned for this beat* panel
(`BeatPlanPanel`) beside the newer notes list down the right, which already
lists the same notes, and squeezed the page between them. There was no
purpose left in it: the panel is gone, and **Notes** now opens and folds the
right-hand list (`ElementNotes`, controlled by the writer through `open` /
`onOpenChange`, remembered as `beatNotesOpen`). Its count is the notes not yet
used.

**Markup** (*there needs to be tools to mark up… when you highlight
something, it'll add a little one with a circle, and then it'll list that note
in the margin… collapsible… numbered. And when you address the note, it can be
hid just like the notes from the research section. They'll be called markup
notes*).

- *Mark up* shows a toolbar whose buttons look like what they do —
  **Highlight** (four colours), **Cross out**, **Underline**, **Note**,
  **Suggest**. Every mark is numbered in a red circle at its end, and listed
  with the same number in a **Markup notes** margin beside the page, where it
  can carry a note. The page widens while marking so the script keeps its
  width. `MARK_KIND_NAMES.strike` is now *Cross out*, Ken's word.
- Saved, the marks are a markup draft as before (addendum 07 §27.3), and the
  writing screen lists **every live markup draft's marks** as markup notes,
  numbered across drafts in the order they were made (`markupNotesOf`). Each
  is found in the draft as it reads now — words over offsets, as a task's
  passage is (`markupNotePlace` → `findPassageInDraft`) — lit on the page with
  the CSS Custom Highlight API by kind, and circled with its number.
- **Addressed** (`mark.addressed`, `setMarkAddressed`) ticks one off; **Hide
  addressed** (on by default) takes it off the list and the page. Numbers do
  not change. The header's **Markup notes (n)** opens and folds the margin,
  and folding it takes the circles off the page too.

**Go** (*in the outliner, when you select a section, subsection… a beat or a
scene, it should have a go button next to it that will take you to the
writing screen exactly where that is. And in the writing screen, the same
thing… at that same point*).

- The chosen outline row carries **Go ▸** (`writingBeatForRow`): a beat or
  subsection opens its own writing screen; a scene or section its first beat;
  a chapter or a plan with rows under it the first row under it that is on the
  track; a row beneath a beat that beat. Greyed out where nothing near it is
  on the track.
- The writing screen's **Outliner ▸** (`outlineRowForBeat`) closes it and
  opens the Outliner — a room, or a book's *Outline* page — with that row
  chosen, its parents unfolded and scrolled into view (`focusRow`).
- Not yet in popped-out windows (the beat's or the Outliner's own window).

### Go, round two (14 November)

- *The go button is greyed out* — on a section of Ken's book on the track
  with no subsection under it. The writing screen writes into a subsection,
  so there was nowhere to open. **Go now makes the section's first
  subsection** (`writingPlaceForRow`): titled as the section, its heading
  hidden so nothing extra prints, then opens it. Go is greyed only where
  nothing near the row is on the track (`canWriteRow`).
- *In this menu, put go to outliner… or go to sculptor… If it's not in the
  sculptor yet, then it'll be grayed out.* The track's right-click on a
  subsection (and on a section, for its first subsection) and the writing
  screen's right-click both end with **Go to the Outliner** and **Go to the
  Sculptor**, greyed with the reason where the beat is in neither
  (`outlineRowForBeat`, `sculptorNodeForBeat`: the card bound to the beat, or
  to its scene or section). The Sculptor opens on that card's map with the
  card revealed, chosen and centred (`focusNode`).
- The Sculptor's own *Open scene / Open beat* on a bound card is now **Go ▸**,
  and opens the writing screen there, as the Outliner's does.
- *When you do the markup and you type in the screen, it's black and the
  text is black.* The Note / Suggest box on the page is a white card with
  black text and a gold **Add**; the margin's note boxes are light text on
  dark.

### Word count, not pages and time, on a book's track (14 November)

From Ken: *in the instructional book, novel, short story, we're not concerned
with running time. So pages and time are only for stage plays, screenplays,
episodics… that will say word count instead… a running word count for each
chapter and each section.* On a prose format (`isProseFormat`: novel, short
stories or a collection, instructional) the track's top row is **Word count**:
each section's own words, the running total to the end of it beneath, the
book's total at the end of the row, and each chapter's words on its band.
Only subsections in the book count. Scripts keep **Pages · time**, and short
form **Time**.

### Go from a window of its own (15 November)

From Ken: *do the Go buttons in popped-out windows.* The writing screen and
the rooms are the workspace's, so a Go pressed in a window of its own asks the
workspace over the document link (`link.ts`: `{ kind: 'go', to, beatId }`, a
place and never a document), and the workspace goes — bringing itself forward
(`panes.focusWorkspace`) when the place is its own. Where the place is a room
that is itself out in a window — the Outliner or the Sculptor — the workspace
brings that window forward and tells it over the link what to show
(`{ kind: 'show', pane, … }`); a beat already in its own window is that window,
brought forward. Wired in every satellite: a beat's window (Go to the Outliner
/ Sculptor, header and right-click), the Outliner's Go, the Sculptor's Go, and
the plot tracks' right-click and their beat dialog.

### The chosen beat, found at a glance (15 November)

From Ken: *when you select a scene, a beat in the scene, it needs to not just
pop to it, but highlight in the manuscript or script view, so you can see
what you're looking at, or have that little side left hand gold line.*

- **Script and Manuscript** (`StoryView`, every format with plot tracks): a
  beat chosen in the tracks or the inspector is scrolled to and **flashes
  gold** as it arrives (about a second and a half), then keeps a **bold gold
  bar** in the page's left margin and a faint gold wash behind its words for
  as long as it is selected. The other beats of its scene, chapter or section
  keep a thinner gold line, so the extent of the scene shows. On the sheets
  the bar sits out in the page margin rather than through the words. Picking
  a scene picks its first beat, so a scene is marked the same way.
- **Short form's Sheet** (`AvSheet`) now follows the tracks too: the chosen
  shot is scrolled to, flashes, and keeps a gold bar down its left edge.
  Clicking into a shot's box selects it in the tracks without moving the
  sheet.
- A choice made in the page itself does not flash or move the page.

## Selecting across lines (21 November 2026)

From Ken: *you have a heading, a paragraph, block quote, and other things that
are separated, you need to be able to highlight all of those, copy and paste
those to another beat… drag and highlight all those and be able to cut,
paste.* Each line of the manuscript is a box of its own, so the browser's
selection stops at its edge. `BeatBody` keeps a selection of its own that does
not: a drag that leaves its line spans from the press to the pointer, Shift+
click extends to another line, and Ctrl/Cmd+A on a wholly selected line takes
every line. It is drawn over the ink as a highlight. Copy puts the plain words
on the clipboard and keeps the lines with their kinds; pasted anywhere in the
program they come back as the kinds of line they were (heading, paragraph,
block quote; action, cue, dialogue). Cut, Delete and Backspace take the span
out and join what was either side; typing replaces it. A press elsewhere lets
it go. In Mark up and in a markup draft, a citation shows as its marker (¹,
*Flesch 1946*), its code kept in the line unseen so marks keep their places.

## The right-click menu is scrolled, not shut (December 2026)

From Ken, 6 December: the spelling menu shut when scrolled with the wheel or
the middle button, or when its scroll bar was pressed. `ContextMenu` now asks
at the window whether a press began on the menu, and while a press or a wheel
that began there is under way no scroll anywhere closes it; the menu also
keeps its scroll to itself (`overscroll-behavior: contain`), so running the
wheel past its end no longer scrolls the page under it. Its listeners are set
once, whatever the opener passes, so a re-render mid-drag cannot reset them.

## Passages in prose, beats in scripts (December 2026)

A novel's chapter and a short story's section are divided into **passages**,
not beats: a script has scenes and then beats, prose has chapters and then
passages. The noun table (`nounsFor`) already said so; the labels that still
said "beat" outright now read it too. The renderer's `subWords(format)` gives
the translated sub and unit nouns, and the domain's `placeName` names a place
as *Scene 12 · Beat 3* or *Chapter 12 · Passage 3*. Threads, motifs, setups and
transfers use it, as do the character, research, outline, edit-check, setups
and preview labels, the satellite window, the timeline's zoom and the split
error. Strings that only ever appear in a script (the slugline, A/V, speech
counts) keep "beat". The Spanish puts the noun in parentheses where a gendered
article would otherwise have to agree with it (*Sin título ({sub})*).

## The page keeps its scrollbar's room (December 2026)

From Ken: on one computer the manuscript flickered, its text blurred, and it
would not take a click. The continuous sheet and the page view are scaled to
the column's width, so on a Mac that shows its scrollbars a page whose height
sat at the column's edge looped every frame: the scrollbar appeared, the
column narrowed, the sheet shrank to fit, the scrollbar went, the column
widened. Both scrollers keep the gutter (`scrollbar-gutter: stable`), so the
width the sheet is scaled to never depends on whether it scrolls.

## The outliner mirrors a script's track, and sends to the Sculptor (December 2026)

From Ken: *there is already a scene in the track view so the outliner should
mirror the main writing screen … the outliner should have the ability to send
to sculptor.*

- **Mirroring.** A script's outline now takes in what is on its track when the
  Outliner opens, not only what is made on the track afterwards, so a project
  whose scenes came first (every new script has its opening scene) shows them,
  bound and green. The untouched starting chapter of a *book* is still left
  out (the stray *Chapter One · Opening beat* Ken saw); a script's opening scene
  is the scene the writer is looking at, so it joins.
- **Send to Sculptor.** Beside Delete, acting on the chosen rows:
  `sendRowsToSculptor` makes each row, with everything under it, a card on the
  project's first board (one is made if there is none), in the outline's
  shape. Chapters are frames; scenes, beats and characters their own cards;
  the rest notes with their outline kind as subtype. The cards are the plan's
  and are not bound: a scene is spoken for by its outline row, one plan item
  per scene (`claimedInScript`). Sending again reuses a card of the same kind
  and title under the same parent. The message offers *Open the Sculptor*.

## Closing asks first (December 2026)

From Ken: *I keep accidentally closing VC Writer … say this will close the
program. Are you sure?* The workspace window's close (its button, Cmd+Q,
Alt+F4) asks *Close VC Writer?* with Cancel the default, and on yes closes the
program, on a Mac too. An update that is installing closes it without asking
(`main/close-guard.ts`).

## Rooms and the beat's writer are windows over the program (December 2026)

From Ken: *the red, yellow, and green dots look like they're part of the beat
screen … The beat screen should be smaller than the overall program screen …
All these need to be pop-up windows … you should be able to have the main
screen underneath.* On a Mac the window's own buttons sat over the beat
writer's top row and over every room, so reaching to close the screen closed
VC Writer.

- **The beat writer** opens at `min(1180px, 100vw − 120px)` by `100vh − 120px`,
  centred, with a window's corners and shadow over a lighter backdrop; the
  corner grip sizes it within the same margin, and a moved screen stops below
  the title bar.
- **Every room** (Research, Sculptor, Outliner, Layout, the narrative map, the
  Note Sorter) is inset 50px from the top and bottom and 40px from the sides,
  with corners and a shadow, the story dimmed around it. A room popped out to a
  window of its own fills that window as before.
- **No open dialog is part of the drag region.** The title bar is
  `-webkit-app-region: drag`; on a Mac a drag region can take the events of
  what is drawn over it. Ken found names in the scene dialog and the beat's
  writer would not take a keystroke on his Mac while the Outliner's would; the
  same file renames in Chromium and in Electron on Linux. `dialog[open]` is
  `no-drag`, offered as the likely cause rather than a proven one.
- **A link on the Links row opens it**: a setup or payoff opens Research's
  Links & threads at Setups & payoffs, a story link at Links (`openAt`
  `wiring-setups` / `wiring-links`), and the landing scene is still chosen.
- **Save As opens beside the project in hand**: the window sends its project's
  path (`fromPath`), so a popped-out window or a project taken over by *Check
  again* no longer opens the dialog in the last project's folder.
- Research's outline names untitled folders with the format's nouns: a
  screenplay's are Scene and Beat, not Section and Subsection.

## Renamed where it stands (December 2026)

From Ken: *you should be able to double click it and rename it. It's a simple
function … it should be the same for all the beats and all the scenes.* On his
Mac the names in the scene dialog and the beat's writer still refused typing
under 1.0.85, for every scene and beat but the first, while the Outliner's took
it. A double-click on a scene's or a beat's **name** on the track now edits it
in place (`TrackRename` in MasterTimeline): the draft is the box's own, Return
or leaving the box commits it as one act, Escape leaves the name as it was. A
double-click beside the name still opens the scene or the beat, and the
right-click menu still has Open. The rename never goes near a dialog.

## Anything linked opens from the track (December 2026)

From Ken: *you should be able to open it from wherever you see things.* A setup
row's name and its marks open Research's Setups & payoffs; a theme's or motif's
name and marks open Themes & motifs; an arc on the Links row opens Links or
Setups & payoffs and has a wide unseen edge to click, the curve being a hairline.

## Open a sample project, from the menus (December 2026)

From Ken: the sample projects *need to be available to people in the help
menu … or maybe in the file menu, say open sample project, and so they can see
how everything works.* File ▸ Open a sample project… and Help ▸ Open a sample
project… open `SampleDialog`, the home screen's list with the sample for the
open project's kind first. Each opens as a new project of the writer's own;
the one open is saved first and stays as it is.

## The screenplay sample, complete (December 2026)

From Ken: *I need a completed project to work from* for the screenplay
tutorials, *and the themes and things that are linked within the script …
showing it in the outliner and the sculptor.* The sample is now the whole of
*Night of the Living Dead* (1968, public domain), written out scene by scene in
our own words with a few of its lines (`apps/web/scripts/shots/classics/
night-full.mjs`), built by `sample-screenplay.mjs`: 24 titled scenes in three
acts on the track, 57 named beats; characters with roles and descriptions, arcs
for Ben, Barbra and Harry; six setups each paid off on its beat; three themes
and four motifs tagged on the lines that carry them; two threads and four story
links; research notes, some filed and used; the outline mirroring the track,
every scene and beat bound, with plan rows under them; a Sculptor map of acts,
turning points and scenes with the cast, places and themes placed from the
library; and each scene's polarity. Names the help screenshots look for are
kept. Rebuild with `cd apps/web && node scripts/samples.mjs`.

## The novel sample, complete (December 2026)

From Ken: *do the same for the novel sample.* The novel sample is now the whole
First Stage of *Great Expectations*, chapters I–XIX in Dickens's own text
(Project Gutenberg #1400, header and licence stripped), built by
`apps/web/scripts/shots/sample-novel.mjs`: 19 titled chapters divided into 64
named passages, each found by its opening words; thirteen characters with roles
and descriptions, arcs for Pip, Joe and Mrs. Joe; five setups, three paid off in
the First Stage and two left open for the later ones; three themes and four
motifs tagged on the sentences that carry them; two threads and four story
links; research notes filed and used, the places among them; the outline bound
to every chapter and passage, with the Second and Third Stages planned as rows
not yet on the track; and a Sculptor map of the three stages with the cast,
places and themes placed. The whole book is 185,000 words; the First Stage is
its own first part, ending where Dickens ended it.

## The short-story sample, complete (December 2026)

From Ken: *do the same for the short story sample.* *Tales of Mystery* keeps
Poe's three tales whole (Project Gutenberg #2148), built by
`apps/web/scripts/shots/sample-short-story.mjs`. The import made every
paragraph a passage; they are gathered into 41 named passages at the turns of
each tale, and each tale divided into three sections, so the track reads story ▸
section ▸ passage. On that: seven characters with roles and descriptions; six
setups each paid off within its tale; three themes and four motifs running
across all three tales, tagged on the sentences that carry them; two threads
and four story links, one of them between tales; research notes and the three
places, filed and used; the outline in the collection's shape, each tale's row
tied to its story marker so the sections nest under it, and a fourth tale (*The
Fall of the House of Usher*) planned as rows not yet on the track; and a
Sculptor map of the three tales with the cast, places and themes placed.

## Research: sorting character work into scenes (December 2026)

From Ken: *you create plots or arcs or characterizations, and then you need to
see if those are used in the script. That's the purpose of the research
section … as you create characterization traits, you can sort those into the
scene.*

- **The list:** the Characters folder, under the cast, and the Themes folder
  list **To place in scenes**: each character's traits with their moments,
  their arc points, and the themes and motifs. Each is marked Used (green),
  Not used (red) or Set aside (grey). *Only what is not used* filters to the
  red ones.
- **Placing:** drag one onto a row of the outline beside, as a note is filed
  there. That places it in the row's scene (`place-in-scene.ts`):
  - a passage row places it in that passage;
  - a chapter or section row places it in the first beat of its scene;
  - a row not yet in the writing says so and places nothing.
- **Same link as the Creator:** it is the usage link the Character Creator
  pins, so it turns green, and red again when the scene goes, by the same rule.
  A whole trait places its first moment not yet used, or a new moment named
  after it.
- **Counts on the rows:** each outline row shows how much is placed there
  (◆ n). A passage counts its own, and a chapter all of it.
- One undo step each.

## Removed writing goes to the Archive (December 2026)

From Ken: *the tracks have text in them, chapters … You can't just simply erase
it. And if you do erase it, it goes in the research section under archive. So
you can bring it back. But if you accidentally hit the X button, it'll ask you,
are you sure.*

- **Asking first:** the × on a scene or chapter box, the × on a passage or
  beat, and the Remove entries in their right-click menus ask first whenever
  anything is written there (words, or a titled or summarised passage). An
  empty one simply goes.
- **Kept whole:** what goes is kept in `removedWriting` (`removed-writing.ts`):
  the record and every passage in it, words and all. So is each written
  chapter of a track removed with *Delete the writing too*, from the track
  view or from Research.
- **The Archive:** Research ▸ Archive lists it under *Removed writing*, with
  its word count and when it went, and *Put it back*. A scene returns to its
  track (the first, if its own is gone) at its old place in the story. A
  passage returns to its scene, or to a scene of its own at the end if that
  scene went too.
- **Not restored:** story links that touched it.

### Links open Research; the zoom is even (January 2027, from Ken)

*"On the links, instead of removing it when you click it, it needs to take
you to the research page and the links, that brings you to that exact link.
Also, the zoom… snaps really small and then snaps at a point where it's just
multiple screens… You should be able to smoothly zoom it in and out without
any jumps."*

- **A link's arc is a way in, not a delete.** Clicking an arc on the timeline
  viewer or the plot tracks opens Research ▸ Links, where *Links between
  scenes* (`StoryLinksList`) lists every story link with both ends named, each
  end a way to that scene in the writing. The clicked link is scrolled to and
  lit. Removing is a button there, asked first.
- **The chip floor is proportional to the zoom** (`chipFloorAt`). A scene on
  the tracks was as wide as its chip column while chips were drawn and its page
  width alone once they were not, so every short scene jumped together at one
  zoom; and once chips were full size the floor stopped growing, so part of the
  slider did nothing. The floor is now `(beat width + padding) × zoom ÷
  CHIP_FULL_ZOOM` everywhere: the board's width follows the slider evenly.
- **Fit is measured** (`fitZoomFor`): the widest zoom at which the real board,
  floors and all, fits the room. The slider's left end reaches it, so dragging
  all the way left draws the whole story.
