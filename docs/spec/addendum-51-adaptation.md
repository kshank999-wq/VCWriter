# Addendum 51 — Novel to screenplay: the Adaptation page

Ken's spec, *VC Writer: Novel-to-Screenplay Adaptation* (24 December 2026),
kept as text in `sources/novel-to-screenplay-adaptation-spec.txt`. This
addendum records **Phase 1 as built** and what is left for the later phases.

## Where it is

A novel's bottom bar has **Adapt**, a room over the workspace like Research
and Layout. The first time it opens, it offers *Start the screenplay*; projects
open unchanged until then. Then:

- **Novel on the left, screenplay on the right**, both live editors (the same
  `StoryView` as Write). The divider drags (20–80%). Each pane collapses. Below
  760 px wide the panes become two tabs.
- **Lock scroll**: the screenplay keeps the first visible linked passage level
  with its source.
- **Manuscript | Breakdown** switches the novel pane.
- **The label bar** sits along the bottom: Scene heading (Ctrl+1), Description
  (Ctrl+2), Character (Ctrl+3), Dialogue (Ctrl+4), Parenthetical (Ctrl+5),
  Transition (Ctrl+6), Voice-over (Ctrl+7) and Skip (Ctrl+0). The *Speaking*
  list chooses the novel character for Character, Dialogue, Parenthetical and
  Voice-over. The shortcuts work only while the cursor is in the novel pane.
- **Statuses in words**: *Sent* and *Skipped* are written in the novel's
  margin, with a gold rule for Sent and a dimmed paragraph for Skipped. Linked
  screenplay lines carry the gold rule too. **Alt-click** either side to bring
  its match into view.

## The rules (`packages/domain/src/adaptation.ts`)

- **Sending always copies.** `sendPassage` never changes the novel's text. The
  only changes made to the words are the screenplay's conventions:
  - capitals for a heading, transition or name;
  - quotation marks taken off dialogue;
  - brackets around a parenthetical;
  - `NAME (V.O.)` above a voice-over line.
- **Dialogue** brings its speaker's cue with it unless the line before is
  already that character's cue.
- **One paragraph can become several elements**: select each part in turn.
- **Where a send lands**:
  1. after the screenplay cursor, if there is one;
  2. else after the last item sent from the same novel chapter;
  3. else at the end of that chapter's screenplay scene;
  4. else at the end of the screenplay.
- **A scene heading** makes a new screenplay scene, titled after the novel
  chapter. The first one reuses the empty scene a new screenplay starts with.
- **Anchors** are the paragraph's id plus the quoted words, so typing anywhere
  else never moves them. Inside the paragraph the words are found again
  nearest where they were (tested with 1,000 words typed above, and words added
  in front in the same paragraph).
- **Status**: a link counts only while its screenplay element exists, so
  deleting the line in the screenplay returns the passage to *Unhandled*. A
  passage can be sent more than once.
- **Characters**:
  - Made on first use (`ensureCharacter`), copying every field of the novel's
    record. Heading and research card are left behind: those records are the
    novel's.
  - Later sends reuse the same character.
  - Renaming in the screenplay is the screenplay's own business.
  - *Characters…* merges by pointing a novel character at another's screenplay
    character.
  - The novel's list is never touched.
- **Introductions**:
  - A send that makes a character opens *Introduce NAME*. It shows the paragraph
    that first names them (whole word, any case), the one before and the two
    after, with the likeliest ticked.
  - The writer can tick several, or select exact words in one.
  - The introduction lands as a Description just before the character's first
    screenplay element, the name replaced by `NAME (age)` when the novel's
    record has an age.
  - *Later* leaves *Needs introduction* on the Characters list. *No
    introduction* puts it away.
  - When reordering puts the first appearance ahead of the introduction, the
    page says so (`misplacedIntroductions`).
- **Breakdown** (`breakdown`):
  - By novel chapter, each item sorted into Setting, Characters, Dialogue,
    Description, Transitions or Skipped, with a count of what is handled.
  - Unhandled paragraphs can be sent as Description or skipped right there.
  - It works the same on an imported novel, because it reads only the
    manuscript and the links.
- **Undo**: every send, skip, introduction and merge goes through
  `project.update`, so Edit ▸ Undo takes it back. The sync bookkeeping
  (`adaptationSync`) is not an undo step (`history.ts` BOOKKEEPING).

## Data (`entities/adaptation.ts`, saved with the novel)

The novel's file has `adaptations[]`. Each one holds:

- `draft`: the whole screenplay, as a native project file;
- `screenplayPath`, null until the first export;
- `links[]`: anchor, label, source text, screenplay element and scene;
- `skips[]`, `characterLinks[]` and `sceneLinks[]`.

A novel can hold several adaptations; the page shows a chooser once there are
two.

The screenplay file has `adaptedFrom`: the adaptation, the novel's id, title
and path, and the ids of its linked lines.

## The linked file

- **Export screenplay…**:
  - Asks where to save, in the system dialog.
  - Writes a native screenplay through the new `project:writeLinked`. That call
    refuses a file someone has open, or one changed since it was last read, and
    writes no snapshot.
  - At the first export it carries copies of the **Outliner and Sculptor** and
    of **Research**, each of which can be unticked.
  - Bindings to novel chapters go to the matching screenplay scenes, or are left
    unattached. Sculptor character entities point at the screenplay's
    characters, or become plain titled entities.
  - These are separate copies, so editing them in the screenplay leaves the
    novel's.
- **Keeping it in step, no manual sync**:
  - While the page is open, every change to the draft is written to the file
    1.2 s later.
  - On opening the page, and whenever the window gets focus, the file is read.
    If it changed in Screenwriting and the draft did not, the file's version
    becomes the draft.
  - If both changed, the page asks which to keep.
  - If the file is open in Screenwriting somewhere, the page says so and waits.
- **Open in Screenwriting** opens the linked file as its own project, with the
  novel closed. The title bar shows **Adapted from *title***, and linked lines
  carry a margin rule. Neither prints.
- **Save an unlinked copy…** writes the screenplay without `adaptedFrom`.

## Verified

- **Domain tests**: `__tests__/adaptation.test.ts`.
- **Browser preview** (the Great Expectations sample):
  - heading, description, dialogue with a new character, and the introduction;
  - undo and redo;
  - the Breakdown.
- **Desktop app run under Electron**:
  - export, then a later send reaching the same file;
  - *Open in Screenwriting* with the *Adapted from* tag;
  - an edit in Screenwriting saved, then shown on the Adaptation page after
    reopening the novel;
  - the novel's file unchanged.

## Phase 2 as built: inner life on screen and the Must show list

The rules are in `packages/domain/src/inner-life.ts` and the records in
`entities/inner-life.ts`. Both are kept in the **screenplay** file
(`innerLifeNotes`, `mustShowItems`), so they work with the novel closed. They
are never among the script's lines, so no print, PDF or document export
carries them. In a run under Electron, an exported PDF had no trace of the
note.

- **Thought (Ctrl+8)**, on the Adaptation page's label bar:
  - Leaves an inner-life note at the landing point in the screenplay scene,
    holding the passage word for word, for the speaker if one is chosen.
  - The novel paragraph reads Sent, and the Breakdown lists it under Thoughts.
  - Every note also puts an item on its character's Must show list (planned
    for that scene) without being added by hand.
- **In the script**:
  - Each note is drawn after the line it follows (or at the top of its scene)
    as a dashed violet box: *Inner life · Open · NAME* and the passage.
  - A scene's planned items show at its top as *Must show here*.
  - These are drawn through `ScriptAsidesContext`, which only the editor's
    `BeatBody` reads, so Preview and print never see them. They are hidden
    under `@media print` as well.
- **The Inner life panel**, down the right:
  - **Notes** can be filtered by character, scene and status (Open, Solved,
    Left out).
  - **Must show** is grouped by character, each with how many are not yet
    shown. Items can be added, planned for a scene, tagged, untagged, left out,
    brought back and removed.
  - It is on the Adaptation page's header and, for a screenplay that uses it,
    on the bar as *Inner life (n)*.
- **The dialog**:
  - The passage at the top, then its character, scene and status.
  - The nine fixed questions (Behaviour to Cut), each with a box, plus *Your
    own idea*, and a star for the idea to use.
  - **No AI; the app never proposes an idea.** Closing, Next and Previous
    save, keeping unstarred ideas; empty boxes are not kept.
  - Next and Previous step through the open notes in script order.
  - *Leave out* and *Reopen*.
- **Write in scene**:
  - Closes the dialog, focuses the note's line with the cursor at the note's
    side, and **types nothing**.
  - A strip shows the starred idea, with *Mark solved by the line I am on*,
    which links the note to the line the writer wrote.
  - If that line is deleted, the note is Open again.
- **Must show status**, worked out from the script as it is now:
  - *Used*: a tagged line exists, or the item's note was solved by a line that
    exists.
  - *Check*: a tagged line was rewritten so the tagged words are gone.
  - *Not used*: the tagged line was deleted. The app says so in a notice
    until *OK*.
  - *Planned*: planned for a scene, nothing tagged yet.
  - *Left out*: the writer let it go.
  - Tagging uses the script text last selected (the whole line when nothing
    is selected). One item can be tagged in several places, and one line can
    show several items.
- **Must show** on the label bar adds the selected novel passage as an item for
  the speaker.
- **Reminders**: a screenplay character's page opens with their Must show list
  and how many are not yet shown. The panel counts by character, and the
  scenes show their planned items.
- **The final check**: before a screenplay's script is printed or exported
  (PDF or document), the unused items are listed by character. *Continue*
  goes ahead and *Go back* cancels; it never blocks. Board, outline and other
  reports are not checked.

## Phase 4 as built: keeping the two in step

The rules are in `packages/domain/src/adaptation-changes.ts`, with the material
fingerprints in `adaptation-material.ts`. The page has **Changes (n)** in its
header (`AdaptationChanges.tsx`). The screenplay never updates itself, and
**every flag is worked out from the two files as they are now**. A flag goes
when its cause does, and nothing has to be kept in sync.

- **Changed**:
  - A live link whose words are no longer in their novel paragraph.
  - The new words are worked out from the paragraph as it was when sent (now
    kept on each link as `sourceParagraph`): the old range, widened by
    whatever was edited across it. Links made before Phase 4 fall back to the
    whole paragraph.
  - Typing elsewhere in the paragraph flags nothing.
  - The novel margin reads *Changed* (amber), and the screenplay line *Novel
    changed*.
  - A line sent with its speaker's cue counts once, and Update leaves the cue
    alone.
- **The choices**:
  - **Update** brings the new words over in the screenplay's conventions.
  - **Keep mine** re-anchors the link to the new words and leaves the line.
  - **Unlink** drops the link.
  - **Show** brings both into view.
  - When the screenplay's copy was edited there (it no longer matches what was
    sent), the panel shows all three versions. Update asks first, and the
    domain refuses without `overwrite`. *An edited screenplay element is never
    overwritten without a choice.*
- **Source removed**: the novel paragraph is gone. The screenplay line is kept
  and marked, until it is unlinked.
- **Screenplay version**:
  - A screenplay scene marked so (`screenplayVersionUnits`) raises no flags,
    and keeps its links, so Alt-click still finds the source.
  - Sends still go into it.
  - Taking the mark off shows at once what changed meanwhile.
- **Scene moves**:
  - When the novel's linked scenes change order (against `novelSceneOrder`,
    kept as scene headings are sent), the panel offers *Move them to match*.
    Scenes only in the screenplay keep their places. This is off by default
    and asked once per move: *Keep the screenplay's order* answers it.
- **Character renames in the novel**:
  - The panel offers *Rename to NEW*, which renames the screenplay character
    and their cues (keeping an extension such as (V.O.)), or *Keep OLD*.
  - A rename in the screenplay never asks and never touches the novel
    (`novelNameAtLink`).
- **Sending Outliner, Research and Sculptor later**:
  - The first export keeps a fingerprint baseline of what it copied, on both
    sides (`materialBaseline`): one key per research item, and one for the
    Outliner and Sculptor together, since they travel as a pair. Exports made
    before Phase 4 start the baseline the first time the page is opened.
  - New and changed items are listed with checkboxes. *Bring over the ticked
    ones* copies them in, with the Outliner and Sculptor bindings mapped
    again. *Not these* stops them showing until they change again.
  - An item edited on both sides shows both versions and comes over only when
    *Replace the screenplay's version* is ticked.
- Every choice is one undoable step. Verified in the preview: typing in the
  novel flagged two links, Update rewrote one, the edited line asked first,
  and Undo restored it.

## Phase 3 as built: dialogue and speakers

The rules are in `packages/domain/src/dialogue-detect.ts`, and the page has a
**Dialogue** tab in the novel pane (`DialoguePass.tsx`). It runs on the
computer, by rules: no AI and no network (a test stubs `fetch` and sees it
never called).

- **Finding spoken words**:
  - By quotation marks in the adaptation's **Dialogue style**: double (“ ” " «
    »), single (‘ ’ ', where an apostrophe between letters is not a close), or
    opening dashes (segments alternate speech and tag).
  - A quote left open carries on into the next paragraph.
  - A title or scare quote (three words or fewer, no speech punctuation,
    inside a sentence) is left alone. Anything else that fools the rules is a
    Check line the writer marks *Not dialogue*.
- **Speakers**:
  - A name on the novel's list near a speech verb (*Dell said*, *said Mara*,
    *Mr. Jaggers bit his forefinger and said*) is **Confident**. The names are
    the full name, aliases, and a first or last name. A short name never
    borrows another character's own name. A short name left by dropping a
    title (Joe, from Mrs. Joe) gives way to a real first name, and a short
    name two characters share names neither.
  - The rest of that speaker's words in the paragraph, or carried into the
    next, are Confident too (*carried on*).
  - **Narrator**: in a first-person book the writer names who "I" is, and *I
    said* then counts as a tag.
  - These are always **Check**: *He said* (suggested from who is in the scene),
    a name beside the line with no speech verb, and an untagged line suggested
    by alternating turns (or the narrator when only one person has spoken).
    So with three or more speakers, untagged lines are never bulk accepted.
- **The writer's choices**:
  - Choosing a speaker (`speakerCorrections`) wins and reworks the untagged
    lines after it. Accepted lines have been sent and are not listed, so
    nothing accepted changes.
  - *Not dialogue* (`rejectedLines`) stops a line being suggested.
- **Accepting**:
  - Sends the words as Dialogue with the speaker's cue. The quotation marks
    and tag are left behind, and a trailing comma becomes a full stop (*You
    opened it.*).
  - A second line from the same speaker gets no second cue.
  - *Parenthetical from the tag* (*said quietly* → (quietly)) is off by
    default.
  - **Accept all Confident** for a chapter is one onUpdate: one step to undo.
- **Today's writing**:
  - The paragraphs added or changed since the last pass, measured against each
    paragraph's fingerprint at *Finish this pass* (`passPrints`,
    `lastPassAt`).
  - Before the first pass, the tab shows a chapter, and a switch shows a
    chapter at any time.
- **Scene headings**: a chapter with no screenplay scene yet offers a heading.
  It is pre-filled from a place on file (a Places or Locations research card
  linked to the chapter, else the first such card or Location record its text
  names, with the record's INT./EXT. and time), for the writer to confirm or
  retype. *Add heading* opens the scene (`addSceneHeading`).
- Tried on the Great Expectations sample:
  - Chapter one, first person with an unnamed convict, has 47 lines, all
    Check.
  - Chapter two, with Pip as narrator, has 70 lines, 37 of them Confident.
    *Accept all* sent them, and one Undo took them all back.

## Later phases (not built)

- **Phase 5**: optional AI labelling (the spec's open question on its cost).
- The tags do not yet draw a mark on the tagged line in the script; the panel
  lists where each item is shown.

## Changes from Ken after the phases (28 December 2026)

- **Fewer labels**: Parenthetical and Transition are gone from the label bar
  ("not necessary"; transitions belong to the shooting script), and so is the
  Dialogue tab's parenthetical-from-the-tag option. The shortcuts are now
  Scene heading Ctrl+1, Description Ctrl+2, Character Ctrl+3, Dialogue Ctrl+4,
  Voice-over Ctrl+5, Thought Ctrl+6 and Skip Ctrl+0.
- **Voice-over is the narrator**: the Dialogue tab's Narrator when one is set,
  else a NARRATOR made in the screenplay alone (NARRATOR (V.O.)). It does not
  ask who is speaking.
- **Dialogue asks who is speaking** when no speaker is chosen. It offers a list
  of the novel's characters and the screenplay's own, with the likeliest
  marked, or a new name made in the screenplay alone. The quotation marks come
  off.
- **Scene headings are built in their parts**: INT./EXT., an editable place
  and a time of day, from the scene dialog's own lists.
- **A heading typed on the page is typed in its parts too**, as Final Draft's
  SmartType does (`scene-heading.ts`): `I` offers INT. and INT./EXT., `E`
  EXT. and EXT./INT.; Tab takes the offer and moves to the place, where every
  place the script and its locations know is offered; Tab again writes the
  " - " and moves to the time of day. Arrows pick, Return takes, Escape puts
  the list away, Shift+Tab goes back a part. An empty heading's Tab still
  re-types the line. The same in Screenwriting, since it is the same page.
- **Character names offered as a cue is typed**, as Final Draft does
  (`cueMatches`, in every script format — screenplay, episodic, this page):
  the names starting with what is typed, in the order `cueSuggestions` ranks
  them for the beat. Arrows pick; Tab takes the name, and the Tab after it
  still asks which voice; Return takes it and goes on to the speech. Names
  come bare; JOHNNY (V.O.) and the rest are offered once a bracket is typed.
- **Slug line** (Ctrl+7 here; Ctrl+8 in a screenplay or episodic, where a
  musical has its lyric): a secondary heading in the scene it is in, for the
  same location — KITCHEN, LATER. Printed like a heading, never a scene.
- **Every scene heading is a scene on export** (`scenesAtHeadings`): a heading
  typed mid-page cuts the story there, so the exported screenplay or episodic
  has a scene per heading with its lines as beats. Slug lines and empty
  heading lines do not.
- **Sends go to the screenplay's cursor**: into an empty line made for them
  (in the label's style, without repeating a cue above it); into the body of a
  line of the same kind, at the caret; and after a character's name, or any
  other line, as the next line.
- **Sent words stay highlighted** in the novel in their label's colour.
  Clicking a heading in the screenplay brings its place in the novel into
  view; the cursor stays in the screenplay. Only Alt-click moves the cursor
  to the match, so any screenplay line can be clicked into and rewritten.
- **A Thought also files a note** under its scene, red or green in that scene's
  notes.
- **Read aloud**: the screenplay pane's Read aloud reads the screenplay back.

## Phase 5 as built: AI labels (28 December 2026)

From Ken: *all AI assisted is by paying for a certain amount of tokens … All AI
is a separate cost … it's not included in the 19.99.* That answers the spec's
open question. AI labels are paid for in **edit credits** (addendum 47): the
same balance, ledger and packs as the AI check.

- **Off until turned on, per project** (`adaptation.aiOn`). The AI labels tab
  explains what happens first. Off, there is no path that sends anything: the
  only call is behind the switch (*with AI off, no manuscript text leaves the
  computer*).
- **What is sent**: only the chosen chapter's paragraphs not yet sent or
  skipped (`paragraphsForReading`), and the characters' names. The page says
  so beside the button, and shows the words, the cost in credits and the
  balance before the press. A long chapter goes in runs of at most 6,000 words
  (`MAX_RUN_WORDS`).
- **The server** (`/api/ai/adaptation-parts`, `lib/ai-adaptation.ts`):
  - Uses the same model and rates as the AI check (`DEEP_CHECK_MODEL`), at low
    effort, on the server: no key in the app.
  - Charged first, with `chargeForRun`, and given back if the reading fails.
    The token cost is written on the ledger row.
- **It cannot write**: the answer's only fields are a paragraph id, a quote and
  one of six parts (description, action, thought, backstory, setting,
  introduction).
- **The guard**: `guardSuggestions` keeps a quote only if it is found word for
  word in its own paragraph. It runs on the server and again in the app.
  Dropped ones are counted and said (*AI output is limited to labels on
  existing text; sent text matches the novel word for word*).
- **Approving**: each suggestion shows the quote in place, its part and the
  label it would send as, with Accept, Not this and Show.
  - Description and action send as Description.
  - Thought and backstory send as Thought (an inner-life note).
  - A setting opens the heading builder.
  - An introduction sends as Description.
- **Tested**: in the domain (guard, unhandled paragraphs, accept and reject).
  In the preview with a stand-in server answer: off sends nothing; the
  paraphrase was dropped; accepting a setting and a thought worked. A real
  reading needs the live key and credits; it was not run here.
