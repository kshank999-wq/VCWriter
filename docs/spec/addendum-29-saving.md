# Addendum 29 — Save as, and save a copy

From Ken:

> VC Writer needs the ability in every single module to be able to save as,
> where you can save it as a location. Save a copy should give you the ability
> to save a copy that gives a version in that location. And it should save the
> location of that file so it can re-find it.

---

## 1. The item that did neither

`File ▸ Save a copy…` has existed since the menus were built (addendum 02 §13).
It carried `Ctrl+Shift+S`, it was never greyed, it never errored — and its
handler read:

```ts
case 'file.saveAs':
  return void project.saveNow();
```

An ordinary save. To the same file. With no dialog and nothing copied. **The
act was its own label's opposite**: *save a copy* saved the original.

This is addendum 20 §16b in its plainest form — *a menu command is the most
durable route in the program and the least likely to be revisited* — and it is
worth recording that the failure mode here was **worse than an unbuilt
feature**, because an unbuilt one is absent and this one answered. A writer who
pressed it got a save, saw *Saved*, and had no way to discover there was no
copy until they went looking for a file that was never written.

## 2. The two acts differ in one thing, and it is not the file

Both ask for a place and write the whole document there. What differs is
**which file you are working in afterwards**:

- **Save as** moves you. You carry on in the new file; the old one stays where
  it is, holding the work as it stood at that moment.
- **Save a copy** leaves one behind. You carry on where you were, in a document
  nothing has changed.

That is why they are two menu items rather than one with a checkbox, and why
everything else is shared: one domain module, one IPC handler, one bridge
method, one `useProject.saveAs(kind)`. **The difference is one branch** — on a
save-as the result is adopted, on a copy it is not — so the two can never come
to mean different things by drifting apart.

The sentences `saveOffer` carries say the thing each act's fear is about. Save
as names **what happens to the file left behind**, because a writer who expects
a *move* and gets a copy has two files and believes they have one. Save a copy
names **what happens to the one in hand**, because the fear it answers is that
the copy becomes the thing being edited.

## 3. A copy says it is one

`copyTitle` appends *copy* to the copy's title, and it is the **only** thing
either act changes about the document — never the file the writer stays in.

The reason is Ken's own word for what this makes: a *version*. A version you
cannot tell from the original is not one. On the desktop the file name would
carry it, but the Projects screen, the recents list, the running heads, the
contents page and the eBook metadata all name the book by its **title**, so a
copy whose title was identical would be indistinguishable everywhere a writer
actually looks for it.

It does not stack: a copy of *Lamp copy* is *Lamp copy*, because the second
word says nothing the first did not.

## 4. The location is remembered because the act writes it down

Ken's third sentence — *it should save the location of that file so it can
re-find it* — needed **no new record**. Both acts call the same
`rememberRecent` that opening and creating a project already call, so a copy
turns up on `File ▸ Open`, in the recents and on the Projects screen beside
everything else.

What was missing was only that nothing was ever written, because nothing was
ever saved anywhere.

`describeSavedTo` then **names the place rather than only the act**: *Saved*
answers nothing about finding it again, which is the whole of what was asked
for. The path is said exactly as the host gave it — a shortened path is a path
you cannot search your own disk for.

## 5. What a place is, is the host's

`window.vcwriter` is deliberately identical in the desktop and the browser so
it may not be sniffed to guess the platform (addendum 09 §8). So neither half
asks where it is running: **the renderer asks the same question and the host
answers with where it landed**, and the screen says that back rather than
composing a sentence about a place it assumed.

- **Desktop**: `showSaveDialog` — a folder and a file name, with the suggested
  name pre-filled.
- **Browser preview**: the preview's own library, keyed by `pathFor`, which has
  refused to collide since it was written.

**The preview half is not a nicety.** The temptation was to say a browser has
no folders and leave the two items dead there — which is addendum 09 §15's
`ok([])` exactly, a feature that is there, tested and working and reads as
unbuilt from the one chair it is looked at from. The `browser://` the path
carries is **said rather than hidden**: it is the one thing somebody needs to
know about a copy made here, that it is in this browser and not on their disk.

## 6. What is written is the document in hand

`printing.ts`'s rule (addendum 02 §8) arriving at the disk. The writer presses
this having just typed something, and a copy that silently predated their last
sentence is the one failure this feature exists to prevent — so the host is
handed the live document and the pending autosave is left alone, there being
nothing to wait for.

Driven in the real browser: a beat renamed through the Inspector and a copy
saved a second later, before any autosave interval could run. The copy holds
*Renamed a moment ago*; the original on disk still holds *Opening beat*. Both
halves of the claim, in one measurement.

## 7. Every single module

A popped-out room (addendum 02 §8) has **no menu bar at all**, so it had no
route to any of this — and §8's rule is that a room on the other monitor must
not be able to do less than the panel it came out of.

**A room does not write the file.** It holds the document and owns no path, so
a room that wrote one would leave the two windows disagreeing about where the
project is — and a save-as done that way would move the workspace's file
without the workspace knowing. So the room **asks** and the workspace acts:
a `command` message on the link carrying a **name and never a document**, so
this can never become a second way to change the writing, and an unrecognised
one does nothing at all.

The new path then reaches every room for free: the link's `doc` message has
carried `path` since it was built, so nothing had to be added for a room to end
up pointing at the right file.

**The keys rather than a bar.** This is addendum 02 §6c's own answer for undo —
these are the program's acts and not a focused field's — and a room that exists
to be pushed onto a second monitor should be the section and almost nothing
else, where a *Save as* button in every room's chrome is the workspace's
business arriving in seven places. So the shortcut the File menu documents
works in a room too, and nothing is said there afterwards, the banner being the
workspace's: a room cannot know whether the dialog was dismissed.

## 8. The accelerators

`Ctrl/Cmd+Shift+S` is the save-as, which is where every other program puts it.
The copy takes `Ctrl/Cmd+Alt+S`: it is the rarer act, and the one whose
accelerator being pressed by accident should not change where somebody is
writing.

## 9. Driven

Measured in Chromium against the real preview build, which is the one Ken uses.

- The File menu reads `Save as… Ctrl+Shift+S` and `Save a copy… Ctrl+Alt+S`.
- *Save a copy…* leaves `browser://The Lamp copy.vcw` beside
  `browser://The Lamp.vcw`, the banner says where it went and that the writer
  has not moved, and the title bar still names the original.
- *Save as…* answers *You are writing in … from now on* and the project's path
  changes.
- The copy carries work typed a second before and never flushed (§6).

One thing caught by looking: a dismissed dialog is **not** a failure and must
not paint one — the writer changed their mind, and a banner reading *could not
save* would read as a fault in the program.

## 2. The rooms, measured — and the keys were not enough

From Ken, sending §1's ask back **word for word** the day it shipped.

In this project that has meant one thing six times (addendum 20 §15c, §16b,
§16c, addendum 25 §4d, §4f): **everything asked for is there and none of it is
reachable from where he is standing.** So it was measured before anything was
written, in the real preview, in all five rooms:

| Room | File menu | Covered by | Ctrl+Shift+S |
| --- | --- | --- | --- |
| Research | in the DOM | its search box | fired |
| Layout | in the DOM | `sculptor-bar` | fired |
| Note Sorter | in the DOM | its tabs | fired |
| Sculptor | in the DOM | `sculptor-bar` | fired |
| Outliner | in the DOM | its tools | fired |

**A room covers the menu bar.** The File button is present and painted over by
the room's own chrome in every one, so from inside any room the only way to
save as was a shortcut with nothing on screen to suggest it existed.

§1 argued the keys were enough — *the program's acts and not a focused field's*
— which is addendum 02 §6c's reason for undo, and it is **right about where the
act belongs and wrong about whether anybody can find it**. Undo's keys are the
two every writer on earth already knows. Nothing about a room says a save-as is
waiting behind one.

The sharper lesson is about the asking. §1 ended by putting the question to
Ken — *if you'd rather have a visible button in each room, say so* — and he
answered by re-sending the whole ask. **A question about whether the feature is
finished is not the writer's to answer**: he said what he wanted the first time
(*in every single module*), and offering a choice between a built thing and a
discoverable one is offering to leave it unfinished.

### What was built

`RoomSave.tsx` — **one component in five bars**, beside each room's `PopOutButton`.
A `Save ▾` button that opens the program's own `ContextMenu`, with the two
items read from `saveOffer`, so a room says exactly what the File menu says.

Three things it does not do, each for a rule already written:

- **It does not build its own menu** (`printing.ts`'s reason): a room with its
  own popover would be a second answer to what these acts are.
- **It does not write the file** (§7): the workspace does, and in a popped-out
  room the ask is relayed.
- **It is absent where a host hands nothing down** — `onPopOut`'s own idiom,
  rather than a control that could only refuse.

### Driven

Rebuilt and measured again in all five rooms: the control is there, the menu
carries both sentences, and *Save a copy…* really writes a second project from
each one. `room-save-surfaces.test.tsx` pins it — **the test §1 did not have,
and its absence is the whole story**: §1's tests proved the acts and not one of
them asked whether a writer could reach them. A sixth room added without a
Save control fails there now rather than shipping.

### Named rather than fixed

A room covers the **whole** menu bar, so Editor, Reports, Window and Help are
unreachable from one too. Only the ask in hand is built here; that is a
separate decision about what a room is, and worth making deliberately.

## 10. Deliberately not built, and named

- **No *Save a copy* of a single room's view.** What is saved is the project;
  a room is a window onto it.
- ~~No choosing the copy's name in the preview.~~ Superseded by §11: the
  preview now asks where, and the name is chosen in that dialog.
- **No *revert to the copy*.** Snapshots are the recovery path (spec §6, §14)
  and a second one would be a second answer to *where do I get the old one
  back*.

## 11. Saving to the writer's own computer from the preview

From Ken: *I tried to use the save as function to save a copy of my work to a
folder on my Google Drive, but it doesn't allow me. It just allows me to save
in the browser. … Can we make sure that that works across all the modules?*

**What it did.** In the preview, Save as and Save a copy wrote a second
project into the browser's own storage and nowhere else. Every export
(Word, text, eBook, the Layout room's files) went to the browser's downloads
folder. Nothing asked where.

**What it does now** (`renderer/disk-files.ts`, `browser-bridge.ts`).

| Act | Chrome and Edge | Safari and Firefox |
| --- | --- | --- |
| **Save as…** | Asks where in the system's save dialog: any folder, a Google Drive, Dropbox or OneDrive folder included. Writes the `.vcw` there, and **every later save writes that file too**. | A download, and the sentence says so. |
| **Save a copy…** | Asks where and writes the copy once. | A download. |
| **Open a project file…** | Remembers the file it came from; saves go back to it. | Read into the browser as before. |
| **Exports** (one file) | Asks where. | A download. |
| **Exports** (several files) | Asks for a folder; the export's own folder is made inside it. | One download per file. |
| **Save .vcw…** (the strip) | Asks where. | A download. |

Every module reaches these through the same bridge calls: `saveProjectAs`
from the menu bar, every room's Save control and the document ribbon;
`saveFile` and `saveExport` from every export. So the change is made once,
in the browser host, and holds in all of them. The desktop is unchanged; it
always asked.

**The dialog is asked first.** A browser opens it only in the moments after a
press. So the bytes are made after the place has been chosen, never before.

**The browser still holds the working copy.** The library entry is what the
preview opens, snapshots and recovers from. The chosen file is kept in step
with it: `saveProject` writes both. The link (library key → file handle) is
kept in a small database of its own, so a reload remembers which file a
project belongs to.

**A file the browser may no longer write is said, not skipped.** After a
reload the browser may need asking again, and it asks only during a press. An
autosave cannot ask, so the save fails with *Saved in this browser. To keep
X.vcw on your computer up to date as well, press Save and allow it.* The work
is never at risk, because the browser copy is written first. The failure is
retried at every save, so a Drive copy cannot fall silently behind.

**A save stays cheap.** The project is turned into text only when a snapshot
or a linked file needs it. `save-cost.test.ts` caught the first version doing
it on every save, which is the cost addendum 20 removed.

**Google Drive in a browser** means the Google Drive folder on the computer:
Drive for desktop, or any synced folder. The browser's dialog cannot reach
drive.google.com itself. A cloud drive is a folder, as `saving.ts` says.

**Driven.** In Chromium, against the built preview, with the system dialog
stood in for:
- A novel saved with File → Save as… was written as `Harbour Lights.vcw`.
- The screen said *Saved to Harbour Lights.vcw, in the folder you chose. You
  are writing in it from now on…*
- Adding a chapter rewrote that file at the next autosave.

`disk-save.test.ts` pins:
- save-as asks, writes, and goes on writing;
- a copy is written once;
- a dismissed dialog saves nothing;
- a lost permission fails the save and loses nothing;
- open writes back to the file it came from;
- both export paths ask where;
- the download fallback says where it went.

## 12. One project, open in one place

From Ken, 7 December: *I want a function to know if the same file is opened
in two places, that the second one will be read-only and give a warning.
Because if you're working off of a Google Drive and you have multiple copies
on different computers … I want to make sure I'm not overwriting on one
computer or another the latest version.*

**Two guards, because a cloud drive is slow.**

1. **A record beside the project.** A window that opens `Book.vcw` writes
   `.Book.vcw.open` in the same folder: the computer's name, when it opened
   it, and when it last said it was still there, refreshed once a minute.
   The drive carries it to the other computers with the project. A window
   that finds somebody else's record opens the project **read-only**, with a
   bar that says where it is open. Closing the project, or VC Writer, removes
   the record. A record not refreshed for ten minutes is a computer that slept
   or crashed and is no longer honoured; on the same computer, a record whose
   program has gone is stale at once, and a second window on the same
   computer is refused exactly as a second computer is
   (`main/project-lock.ts`).
2. **Never over a later save.** Every save first reads the file on disk and
   compares it with what this window read or last wrote. If somebody else has
   saved it since — the record had not reached this computer yet, or this
   computer woke from sleep after the other took it over — nothing is
   written and the window turns read-only (`saveProject`'s `guard`).

**The bar's ways out.** Open elsewhere: *Check again* once it is closed there
(it then opens the latest file here), and *Edit here anyway* for a computer
the writer knows is closed, after saying that the other one will stop
saving. Saved elsewhere since: *Open the latest*, after saying that what was
written here since the last save is not kept, and *Save a copy*, which keeps
it. *Save As* also leaves the bar behind, into a file nobody else has.

Every save asks whether the record is still this window's, so a project taken
over on the other computer stops saving here at its next autosave rather
than at the next minute. A project sent extracts from another project (addendum
42 §11) is refused while it is open somewhere. The preview and the Writers
Room have no files on a shared drive, and have none of this.

### 12a. The read-only bar at the top, flashing at a refused edit (December 2026)

From Ken: in a screenplay he renamed the first scene, and then could rename no
other scene or beat. That is this section's read-only state arriving after the
first edit's save (the file open or saved elsewhere), with its reason in a thin
line along the bottom edge that went unseen. The bar now sits under the title
bar, in larger type on a red ground (at the foot of the beat's writer, whose
top row is its name and Close), and `useProject` counts each edit it refuses
(`refused`): the bar flashes at each, so a keystroke that does nothing points
at why.

### 12b. Check again keeps checking; no page dialogs (December 2026)

From Ken, on his PC: he closed the project on the Mac and pressed Check again,
and nothing said it had closed; after *Edit here anyway* the scene's name froze
and its caret kept vanishing.

- **The Mac did let go**: its marker was gone from Drive and the PC's own was
  there. Google Drive takes a minute or two to carry a deleted marker across,
  so one look comes too early. *Check again* now looks first
  (`project:heldBy`, which takes nothing); still held, the bar says *still open
  there at …, it last said so at …* and looks again every 15 seconds, and the
  moment the marker is gone the project opens here for writing.
- **No `confirm()` or `alert()` in the page.** On Windows a text box can come
  back from the page's own blocking dialog without its caret. Every question
  goes through `ask()` (`renderer/ask.ts`): in the program, the host asks in
  the system's dialog (`dialog:ask`) and gives the page the keyboard back; the
  browser preview asks as a page does.
