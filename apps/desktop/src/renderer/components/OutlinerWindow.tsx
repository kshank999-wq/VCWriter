import { tr } from '../i18n/rich';
import { N_, currentLanguage, t, useLanguage } from '../i18n';
import { subWords } from '../nouns';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RoomSave } from './RoomSave';
import { RoomFormat } from './RoomFormat';
import { scrollNudge, zoneFor, type OutlineZone } from '../drag';
import { ResearchShelf, type ShelfCarry } from './ResearchShelf';
import { NoteRewrite } from './NoteRewrite';
import { usePhoneNotes } from '../phone-notes';
import { PopOutButton } from './PopOutButton';
import {
  isInstructional,
  isWordProcessor,
  addItem,
  approveCapture,
  bindRow,
  boardsOf,
  carryNodeToOutline,
  canPromote,
  divisionSpan,
  createOutline,
  filterOutline,
  findOutline,
  findOutlineItem,
  foldAll,
  OUTLINE_CASES,
  OUTLINE_CASE_WORDS,
  castRowName,
  describeOutlineCase,
  outlineCaseOf,
  setOutlineCase,
  type OutlineCase,
  followOutline,
  indentItem,
  outlineLevels,
  isPromoted,
  isUnder,
  moveItem,
  dropPlacement,
  dropOutlineRow,
  alignScriptToOutline,
  adoptScriptIntoOutline,
  alignOutlineToScript,
  sendRowsToSculptor,
  nudgeItem,
  numberOfSub,
  numberOfUnit,
  numberedTitle,
  outlineNumbers,
  outdentItem,
  outlineChildren,
  outlineAsText,
  outlineRows,
  outlineTally,
  outlinesOf,
  promotableUnits,
  promoteKindOf,
  promoteKindIn,
  trackLevelOf,
  promoteRow,
  promoteAll,
  refusedRows,
  promotedOf,
  removeItems,
  rowOutOfStep,
  rowSource,
  rowTitle,
  rowsRemovalComfort,
  rowsRemovalQuestion,
  sceneCardOf,
  setRowsStatus,
  setSceneGrid,
  statusesIn,
  unpromoteRow,
  updateItem,
  canWriteRow,
  writingPlaceForRow,
  updateUnit,
  whatGoesWithRows,
  whyUnnumbered,
  type Outline,
  type OutlineItem,
  type OutlineItemId,
  type OutlineId,
  type OutlineFilter,
  type OutlineRow,
  type ProjectFile,
  type ResearchItemId,
  type StructuralUnitId,
  nounsFor,
  type ProjectFormat,
  type SaveKind,
  addNoteToOutline,
  fileNoteUnder,
  placeOf,
} from '@vcwriter/domain';

/**
 * The Outliner (addendum 06), stages 2–7: the outline on screen, moved about
 * by hand, the research shelf it is filled from, the way into the script, the
 * scene card, and the board to carry material from.
 *
 * **A traditional outline.** Indentation guides, disclosure arrows, and a
 * weight that falls away with depth — scene rows strongest, beats lighter,
 * supporting rows lighter still — so the hierarchy reads at a glance without
 * being read (§9).
 *
 * Nothing here decides the shape: `outlineRows` walks the tree and hands back
 * every visible row with its depth, and this draws what it is given. The rules
 * about what can go where live in the domain, where they can be tested.
 */

interface OutlinerWindowProps {
  file: ProjectFile;
  open: boolean;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** The outline as a document (§12 stage 9). Absent where there is no printer. */
  onPrint?(outlineId: string): void;
  onExport?(outlineId: string): void;
  /**
   * Take the outline to a window of its own (addendum 02 §8). Absent in the
   * window that already is one.
   *
   * The outline beside the script is the thing this is for: a writer
   * promoting rows into the manuscript wants to see the manuscript take them.
   */
  onPopOut?(): void;
  /**
   * Save the project somewhere else, from in here (addendum 29 §2). A room
   * covers the menu bar, so without this the two acts are reachable only by a
   * shortcut nobody can see. Absent where a host hands nothing down.
   */
  onSaveAs?(kind: SaveKind): void;

  /**
   * Mounted as a page of the workspace rather than laid over it (addendum 19
   * §5): on a book the Outliner is the *Outline* page on the bar, so it sits
   * inside the main area with the page bar still under it, and its × means
   * *to the Book*. The same component; only where it is mounted differs.
   */
  page?: boolean;
  /**
   * **The Outliner inside a document** (addendum 42 §9). Each is optional and
   * absent everywhere else, so every other mount is unchanged.
   *
   * - `outlineId` pins the one outline this host shows (the document's own).
   * - `promotion: false` leaves out Add to track, the scene card and the
   *   promotion panel: a document has no track to put a row on.
   * - `numbers` replaces the outline's own numbering with the host's.
   * - `onOpenRow` is a double-click on a row: the document goes to the
   *   heading the row stands for.
   * - `toolbar` is the host's own controls, after the row buttons.
   */
  outlineId?: string;
  promotion?: boolean;
  numbers?: ReadonlyMap<string, string>;
  onOpenRow?(item: OutlineItem): void;
  toolbar?: React.ReactNode;
  /**
   * Send the chosen rows, and everything under them, to a project (addendum
   * 42 §13). Given only where the host can send them; the button is then
   * beside Delete and acts on the same selection.
   */
  onSendRows?(items: OutlineItem[]): void;
  /** The host's own lines about the chosen row, under its notes: a document's *Sent to…* receipts. */
  rowDetail?(item: OutlineItem): React.ReactNode;
  /**
   * **Go** to where a row is written (from Ken, 13 November): the chosen row
   * carries a Go button that opens the writing screen at its beat or
   * subsection. Absent where the host has no writing screen to open.
   */
  onGoToWriting?(beatId: string): void;
  /** Open the Sculptor, offered after rows are sent there. Absent where the host has none. */
  onOpenSculptor?(): void;
  /**
   * The row to show, from the writing screen's own **Go** (the other way):
   * chosen, its parents unfolded, scrolled to. A new `token` asks again.
   */
  focusRow?: { outlineId: string; itemId: string; token: number } | null;
}

/** How far one level of depth moves a row in. */
const STEP = 22;

/**
 * What each type is called, and the mark it carries.
 *
 * A compact mark rather than a word on the row itself: the title is what the
 * writer is reading, and *CHARACTER —* in front of every one of them is a
 * column of noise down the left of the outline (§9).
 */
const MARKS: Record<string, string> = {
  chapter: '▤',
  scene: '▣',
  beat: '◈',
  note: '✎',
  idea: '✦',
  character: '☺',
  setting: '⌂',
  prop: '❖',
};

/**
 * What each type is called **in this format** (addendum 16 §14).
 *
 * `scene` and `beat` are the outline's own two structural kinds and are named
 * from the table, so a textbook's tree offers Section and Subsection rather
 * than Scene and Beat. The rest are the writer's material and mean the same
 * thing in every format.
 *
 * The three narrative kinds are **absent on a book** rather than renamed: a
 * professor has no use for a Character, a Setting or a Prop, and the honest
 * thing is not to offer them — the same rule the research menu follows.
 *
 * A book has a **Chapter** above its sections (addendum 19 §2): a page that
 * announces the subject, under which the writing begins. It is the one kind
 * whose place is fixed at the top, and it is only a book's — a novel's unit is
 * already called Chapter, and offering it a second one would be two words for
 * one thing.
 */
const kindsFor = (format: ProjectFormat): Record<string, { name: string; mark: string }> => {
  const nouns = nounsFor(format);
  const shared: Record<string, { name: string; mark: string }> = {
    scene: { name: nouns.unit, mark: MARKS['scene']! },
    beat: { name: nouns.sub, mark: MARKS['beat']! },
    note: { name: N_('Note'), mark: MARKS['note']! },
    idea: { name: N_('Idea'), mark: MARKS['idea']! },
  };
  if (isInstructional(format)) return { chapter: { name: N_('Chapter'), mark: MARKS['chapter']! }, ...shared };
  // A document's outline is its headings, with notes and ideas among them
  // (addendum 42 §9). Scenes and beats are a story's.
  if (isWordProcessor(format)) {
    return { heading: { name: N_('Heading'), mark: MARKS['chapter']! }, note: shared['note']!, idea: shared['idea']! };
  }
  return {
    ...shared,
    character: { name: N_('Character'), mark: MARKS['character']! },
    setting: { name: N_('Setting'), mark: MARKS['setting']! },
    prop: { name: N_('Prop'), mark: MARKS['prop']! },
  };
};

/**
 * What a note can be added to the outline as, under a row of this kind: the
 * level below it (a section under a chapter, a subsection under a section),
 * and a Note.
 */
const addChoices = (parentKind: string, levels: readonly string[], format: ProjectFormat) => {
  const at = levels.indexOf(parentKind);
  const below = at === -1 ? levels[levels.length - 1] : levels[Math.min(at + 1, levels.length - 1)];
  const kinds = [...new Set([...(below ? [below] : []), 'note'])];
  return kinds.map((kind) => ({ kind, label: kindName(kind, format) }));
};

/**
 * Whether a row's own words are not in the manuscript yet: it has words, and
 * it is a plan, or the subsection it became has nothing written in it.
 */
const wordsNotInBook = (file: ProjectFile, item: OutlineItem): boolean => {
  if (item.body.trim().length === 0) return false;
  if (item.boundBeatId) {
    const beat = file.beats.find((one) => one.id === item.boundBeatId);
    return !beat || beat.manuscript.elements.every((element) => element.text.trim().length === 0);
  }
  return promotedOf(file, item) === null;
};

const nameOf = (kind: string, format: ProjectFormat): string =>
  kindsFor(format)[kind]?.name ?? kind.replace(/_/g, ' ');

/** The kind's name as the writer reads it, in their language. */
const kindName = (kind: string, format: ProjectFormat): string => t(nameOf(kind, format));

/** "An idea", "a note" — the right article for a type the writer may have named. */
const article = (name: string): string =>
  `${/^[aeiou]/i.test(name) ? 'An' : 'A'} ${name.toLowerCase()}`;

/**
 * What an empty row of each kind asks for.
 *
 * A textbook is asked to *name* its sections rather than to say what happens
 * in them, because nothing happens in a section on refraction (§14).
 */
const placeholderOf = (kind: string, format: ProjectFormat): string => {
  const nouns = nounsFor(format);
  if (kind === 'chapter') return 'name the chapter';
  if (kind === 'scene') return t('name the {unit}', { unit: nouns.unit.toLowerCase() });
  if (kind === 'beat') {
    return isInstructional(format) ? t('name the {sub}', { sub: nouns.sub.toLowerCase() }) : 'what happens';
  }
  return 'say what it is';
};
const markOf = (kind: string): string => MARKS[kind] ?? '•';

export function OutlinerWindow({
  file,
  open,
  onClose,
  onUpdate,
  onPrint,
  onExport,
  onPopOut,
  onSaveAs,
  page = false,
  outlineId: pinned,
  promotion = true,
  numbers: hostNumbers,
  onOpenRow,
  toolbar,
  onSendRows,
  rowDetail,
  onGoToWriting,
  onOpenSculptor,
  focusRow = null,
}: OutlinerWindowProps) {
  useLanguage();
  const outlines = outlinesOf(file);
  const [chosenOutlineId, setOutlineId] = useState<string | null>(null);
  const outlineId = pinned ?? chosenOutlineId;
  const [selected, setSelected] = useState<OutlineItemId | null>(null);
  /** The note open in the rewrite screen, from the shelf (addendum 28 §9). */
  const [rewriting, setRewriting] = useState<ResearchItemId | null>(null);
  /**
   * The rest of a selection of more than one (§8).
   *
   * `selected` stays the one the panel is about — a panel showing four rows
   * at once would be showing none of them — and this is everything else that
   * a bulk action applies to.
   */
  const [alsoPicked, setAlsoPicked] = useState<ReadonlySet<string>>(new Set());
  /**
   * Delete has been pressed and the selection is what would go (addendum 19
   * §4). A flag rather than a list, because the selection *is* the list and a
   * second copy of it would be the one to fall out of step.
   */
  const [removing, setRemoving] = useState(false);
  const [filter, setFilter] = useState<OutlineFilter>({});
  /** Says the copy happened, since a clipboard write leaves nothing on screen. */
  const [copied, setCopied] = useState(false);
  /** The row whose title is being typed, so a fresh one can be typed into at once. */
  const [editing, setEditing] = useState<OutlineItemId | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  /**
   * What is being dragged, in a ref as well as in state.
   *
   * `dataTransfer.getData` is empty during `dragover` by design, and the
   * handler has to know what is being carried in order to say whether a row is
   * a legal place to put it — so the payload is held here, exactly as the
   * structure board does it.
   */
  const carrying = useRef<{ kind: 'row'; id: OutlineItemId } | ShelfCarry | null>(null);
  const [dragging, setDragging] = useState<OutlineItemId | null>(null);
  /** True while anything at all is being carried, including off the shelf. */
  const [carryingAny, setCarryingAny] = useState(false);
  /** What the phone has sent, so a note can be dragged into a place here (§15). */
  const phone = usePhoneNotes(file.project.id as string);
  /** The research item a linked row points at, revealed on the shelf (§5). */
  const [reveal, setReveal] = useState<ResearchItemId | null>(null);
  const [over, setOver] = useState<{ id: OutlineItemId; zone: OutlineZone } | null>(null);
  /** The last pointer height, so the list can scroll itself while held. */
  const edge = useRef(0);

  // Auto-scroll while something is dragged near the top or bottom of a long
  // outline (§8). Without it the row being aimed at cannot be reached at all.
  useEffect(() => {
    if (!carryingAny) return undefined;
    let frame = 0;
    const step = () => {
      const list = listRef.current;
      if (list && edge.current !== 0) list.scrollTop += edge.current;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [carryingAny]);

  const outline: Outline | null = useMemo(() => {
    if (outlines.length === 0) return null;
    const chosen = outlineId ? outlines.find((candidate) => (candidate.id as string) === outlineId) : undefined;
    return chosen ?? outlines[0] ?? null;
  }, [outlines, outlineId]);

  // **Shown a row from the writing screen** (the other half of Go): that
  // outline, its parents unfolded, the row chosen and scrolled to.
  useEffect(() => {
    if (!open || !focusRow) return undefined;
    if (!pinned) setOutlineId(focusRow.outlineId);
    const target = outlines.find((one) => (one.id as string) === focusRow.outlineId);
    const folded: string[] = [];
    for (let at = target?.items.find((one) => (one.id as string) === focusRow.itemId)?.parentId ?? null; at; ) {
      const parent = target?.items.find((one) => one.id === at);
      if (!parent) break;
      if (parent.collapsed) folded.push(parent.id as string);
      at = parent.parentId;
    }
    if (folded.length > 0) {
      onUpdate((current) =>
        folded.reduce((file, id) => updateItem(file, focusRow.outlineId as OutlineId, id as OutlineItemId, { collapsed: false }), current),
      );
    }
    setSelected(focusRow.itemId as OutlineItemId);
    setAlsoPicked(new Set());
    const frame = requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.querySelector(`.outline-row[data-row="${focusRow.itemId}"]`)?.scrollIntoView({ block: 'center' }),
      ),
    );
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, focusRow?.token]);

  // A project with no outline gets one the first time the Outliner is opened.
  // Unlike a board it starts genuinely empty: there is no row a story must
  // have, so offering one would be the template §1 refuses.
  useEffect(() => {
    if (open && outlines.length === 0) onUpdate((current) => createOutline(current).file);
  }, [open, outlines.length, onUpdate]);

  // **The outline mirrors the track** (from Ken, December 2026: *there is
  // already a scene in the track view so the outliner should mirror the main
  // writing screen*). What is on the track and in no row joins the outline
  // when it opens, as it does when made on the track: a script's opening
  // scene, or anything made before the outline was.
  useEffect(() => {
    if (!open || !promotion || outlines.length === 0) return;
    if (adoptScriptIntoOutline(file) === file) return;
    onUpdate((current) => {
      const adopted = adoptScriptIntoOutline(current);
      return adopted === current ? current : alignOutlineToScript(adopted);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, promotion, outlines.length, file.units.length, file.beats.length]);

  const found = useMemo(
    () => (outline ? filterOutline(file, outline, filter) : { shown: new Set<string>(), hits: new Set<string>() }),
    [file, outline, filter],
  );
  const filtering = useMemo(
    () =>
      Boolean(
        filter.query?.trim() ||
          filter.kinds?.length ||
          filter.status ||
          filter.linked !== undefined ||
          filter.promoted !== undefined,
      ),
    [filter],
  );
  const rows = useMemo(
    () => (outline ? outlineRows(outline, filtering ? found.shown : undefined) : []),
    [outline, filtering, found],
  );
  const tally = useMemo(() => (outline ? outlineTally(outline) : null), [outline]);
  /**
   * Each row's ancestors' kinds, outermost first, so the guide at each level
   * can take the colour of the row it hangs from (from Ken: *each tier has a
   * different colour, a box around it, so you can easily see what is where*).
   */
  const lineage = useMemo(() => {
    const byId = new Map((outline?.items ?? []).map((one) => [one.id as string, one]));
    const out = new Map<string, string[]>();
    for (const one of outline?.items ?? []) {
      const kinds: string[] = [];
      let at = one.parentId ? byId.get(one.parentId as string) : undefined;
      while (at) {
        kinds.unshift(at.kind);
        at = at.parentId ? byId.get(at.parentId as string) : undefined;
      }
      out.set(one.id as string, kinds);
    }
    return out;
  }, [outline]);
  /**
   * The decimal numbers down the outline (addendum 16 §15).
   *
   * Read from the tree every time, so indenting a row makes it 1.2.1 with
   * nothing run and nowhere to type the figure.
   */
  const ownNumbers = useMemo(
    () => (outline ? outlineNumbers(file, outline) : new Map<string, string>()),
    [file, outline],
  );
  const numbers = hostNumbers ?? ownNumbers;
  const nouns = nounsFor(file.project.format);

  /** What the last Add all to track did, said under the toolbar. */
  const [placedSay, setPlacedSay] = useState<string | null>(null);
  /** The message above is the Sculptor's, so it offers to open it. */
  const [sentToSculptor, setSentToSculptor] = useState(false);
  const write = (mutate: (current: ProjectFile, id: Outline['id']) => ProjectFile) => {
    if (!outline) return;
    onUpdate((current) => mutate(current, outline.id));
  };

  const chosen = outline && selected ? findOutlineItem(outline, selected) : null;
  /** The note in the rewrite screen, and the row it is added under: the one it was sorted into, else the chosen row. */
  const rewriteItem = rewriting ? (file.researchItems.find((one) => one.id === rewriting) ?? null) : null;
  const rewriteParent = (() => {
    if (!rewriteItem || !outline) return null;
    const sorted = placeOf(rewriteItem.place);
    if (sorted?.kind === 'plan') {
      const row = findOutlineItem(outline, sorted.itemId);
      if (row) return row;
    }
    return chosen;
  })();
  /** Everything a bulk action applies to: the chosen row, and the rest. */
  const picked = useMemo((): OutlineItemId[] => {
    const ids = new Set(alsoPicked);
    if (selected) ids.add(selected as string);
    return [...ids] as OutlineItemId[];
  }, [alsoPicked, selected]);
  /** How many chapters, sections and subsections are not in the track yet: the red dots. */
  const missing = outline ? outline.items.filter((one) => promoteKindIn(outline, one) !== null && promotedOf(file, one) === null).length : 0;
  /** And how many in the track stand somewhere other than where the outline now has them. */
  const outOfStep = outline ? outline.items.filter((one) => promotedOf(file, one) !== null && rowOutOfStep(file, outline, one.id) !== null).length : 0;
  /** Whether Add to track has anything to do: one chosen row the rules would take. */
  const sendable =
    outline !== null &&
    picked.some((id) => {
      const item = findOutlineItem(outline, id);
      return item !== null && canPromote(file, outline, item) === null;
    });
  /** What Delete would take, counted before the question is asked. */
  const going = outline && removing ? whatGoesWithRows(outline, picked) : null;

  /**
   * Choosing a row: on its own, added to, or a run of them.
   *
   * Shift takes everything between the last one and this, reading the outline
   * as it is drawn rather than as it is stored — a run is what the eye sees,
   * which under a filter is only the rows on screen.
   */
  const choose = (itemId: OutlineItemId, how: { add?: boolean; through?: boolean }) => {
    if (how.through && selected) {
      const from = rows.findIndex((row) => row.item.id === selected);
      const to = rows.findIndex((row) => row.item.id === itemId);
      if (from !== -1 && to !== -1) {
        const run = rows.slice(Math.min(from, to), Math.max(from, to) + 1);
        setAlsoPicked(new Set(run.map((row) => row.item.id as string)));
        setSelected(itemId);
        return;
      }
    }
    if (how.add) {
      // The same gesture takes one back out again, as long as it is not the
      // one the panel is about: that one leaves by being replaced.
      if (alsoPicked.has(itemId as string) && selected !== itemId) {
        setAlsoPicked((current) => {
          const next = new Set(current);
          next.delete(itemId as string);
          return next;
        });
        return;
      }
      setAlsoPicked((current) => {
        const next = new Set(current);
        if (selected) next.add(selected as string);
        next.delete(itemId as string);
        return next;
      });
      setSelected(itemId);
      return;
    }
    setAlsoPicked(new Set());
    setSelected(itemId);
  };

  /**
   * The outline as indented text, on the clipboard (§12 stage 9).
   *
   * A file would make the writer find it again; the clipboard puts it where
   * they were already going — an email, a treatment, a notes application.
   * `navigator.clipboard` is refused in some contexts and there is no useful
   * thing to tell a writer about why, so the old way stands behind it.
   */
  const copyAsText = async () => {
    if (!outline) return;
    const text = outlineAsText(file, outline);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const box = document.createElement('textarea');
      box.value = text;
      box.style.position = 'fixed';
      box.style.opacity = '0';
      document.body.append(box);
      box.select();
      document.execCommand('copy');
      box.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  /** Whether this row is somewhere the carried one could actually go. */
  /** The structural levels Tab and Shift+Tab step a row through. */
  const levels = useMemo(() => outlineLevels(file.project.format), [file.project.format]);

  /**
   * The rows a drag carries (from Ken: *grab multiple sub-elements and drag
   * them to a new place … per the rules*): every picked row when the one
   * grabbed is among them, else just that one. Top to bottom as the outline
   * reads, and a row inside another picked row goes with that row rather
   * than on its own.
   */
  const carriedRows = useCallback(
    (heldId: OutlineItemId): OutlineItemId[] => {
      if (!outline || !picked.includes(heldId) || picked.length < 2) return [heldId];
      const chosen = new Set(picked.map((one) => one as string));
      return outlineRows(outline)
        .map((row) => row.item.id)
        .filter((one) => chosen.has(one as string))
        .filter((one) => !picked.some((other) => other !== one && isUnder(outline, one, other)));
    },
    [outline, picked],
  );

  const canDrop = useCallback(
    (targetId: OutlineItemId): boolean => {
      const held = carrying.current;
      if (!outline || held === null) return false;
      // Anything off the shelf can land anywhere: it is not in this tree yet,
      // so there is nothing for it to be put inside of.
      if (held.kind !== 'row') return true;
      // No carried row may be the target, or hold it: a row cannot be put
      // inside itself; the domain refuses it too, but the indicator should
      // not offer what will not happen.
      return carriedRows(held.id as OutlineItemId).every((one) => one !== targetId && !isUnder(outline, targetId, one));
    },
    [outline, carriedRows],
  );

  const drop = (targetId: OutlineItemId, zone: OutlineZone) => {
    const held = carrying.current;
    if (!outline || held === null || !canDrop(targetId)) return;

    write((current, id) => {
      // The target is read from the document being written to, not from the
      // render that built this handler: a drop is the end of a gesture that
      // has been re-rendering on every move, and where it lands must be
      // decided by what the outline is now.
      const live = findOutline(current, id);
      const target = live ? findOutlineItem(live, targetId) : null;
      if (!target) return current;

      // Into: the last child of the row, which is where a thing added to
      // something belongs. Beside: its sibling, above or below it.
      const where = {
        parentId: zone === 'into' ? target.id : target.parentId,
        ...(zone === 'before' ? { beforeId: target.id } : {}),
        ...(zone === 'after' ? { afterId: target.id } : {}),
      };
      // A note off the shelf is **sorted into** the row it is dropped on
      // (addendum 28 §9, from Ken: *they're going to be dropped into the
      // categories in the outline… it won't include those notes yet because
      // you still have to process them*). No row is made: the note waits under
      // the row, on the shelf, until it is rewritten and added.
      if (held.kind === 'research') {
        queueMicrotask(() => setSelected(target.id));
        return fileNoteUnder(current, held.id, { kind: 'plan', itemId: target.id });
      }
      /**
       * A note off the phone (addendum 09 §15).
       *
       * **Filed and placed in one act**: `approveCapture` makes the research
       * note and then the row that reads it, and throws rather than leaving
       * half of it — `captureFromScript`'s rule, since a note filed into a
       * folder while the writer was watching the outline is the one confusing
       * outcome.
       */
      if (held.kind === 'note') {
        const note = phone.notes.find((one) => one.id === held.id);
        if (!note) return current;
        try {
          const done = approveCapture(current, note, {
            kind: 'outline',
            outlineId: id,
            parentId: where.parentId,
            afterId: 'afterId' in where ? (where.afterId ?? null) : null,
            beforeId: 'beforeId' in where ? (where.beforeId ?? null) : null,
          });
          // The project has changed, so the phone's copy is marked done
          // whatever happens next; the note leaves the shelf either way.
          void phone.resolve(done.capture).then((why) => phone.setError(why));
          return done.file;
        } catch (cause) {
          phone.setError(cause instanceof Error ? cause.message : t('That note could not be placed'));
          return current;
        }
      }
      // A card off the board, carried across with everything under it (§2).
      if (held.kind === 'node') {
        const board = boardsOf(current)[0];
        if (!board) return current;
        return carryNodeToOutline(current, board.id, held.id, id, {
          under: where.parentId,
          afterId: 'afterId' in where ? where.afterId : null,
          beforeId: 'beforeId' in where ? where.beforeId : undefined,
        }).file;
      }
      // A row carries everything under it, and lands where the book's shape
      // says: a section beside sections, a subsection inside one.
      // Two rules (from Ken): onto a row puts it inside; between rows puts it
      // beside, at that level. The track then follows the outline's order.
      // Several picked rows go one after another, in the outline's order:
      // all inside the target, or in a run beside it.
      let next = current;
      let anchor = targetId;
      let side: OutlineZone = zone;
      for (const one of carriedRows(held.id as OutlineItemId)) {
        const dropped = dropOutlineRow(next, id, one, anchor, side, levels);
        if (!dropped) continue;
        next = dropped;
        if (side !== 'into') {
          anchor = one;
          side = 'after';
        }
      }
      return next === current ? current : alignScriptToOutline(next);
    });
    if (held.kind === 'row') setSelected(held.id);
  };

  const onListDragOver = (event: React.DragEvent) => {
    if (carrying.current === null) return;
    const list = listRef.current;
    if (!list) return;
    const box = list.getBoundingClientRect();
    edge.current = scrollNudge(event.clientY, box.top, box.bottom);
  };

  /**
   * A new row, put where the writer is looking.
   *
   * A **Scene** always goes at the top level — it is the primary story unit,
   * and one nested inside another scene is not a thing the outline means.
   *
   * Everything else depends on how it was asked for, and the two are different
   * sentences. Pressing **+ Character** with a beat selected means *give this
   * beat a character*, so it goes **under** it. Pressing **Return** at the end
   * of a character means *another one of these*, so it goes **beside** it —
   * a beat inside a beat is not what anybody means by "another beat".
   */
  const add = (kind: string, beside = false, fromId: OutlineItemId | null = null) => {
    write((current, id) => {
      const live = findOutline(current, id);
      // Return names its own row: the selection may not have caught up with
      // a row made a moment ago, and the row the caret is in is the fact.
      const at = fromId ?? selected;
      const here = live && at ? findOutlineItem(live, at) : null;
      const chain = live && here ? chainOf(live, here) : [];
      const top = chain[chain.length - 1] ?? null;
      // A chapter is the other kind whose place is the top (addendum 19 §2),
      // and a section goes under the chapter the writer is in, after the
      // section they are in — or at the top where there is no chapter.
      const inChapter = kind === 'scene' && top?.kind === 'chapter';
      const parentId =
        kind === 'chapter' || (kind === 'scene' && !inChapter)
          ? null
          : inChapter
            ? top.id
            : beside
              ? here?.parentId ?? null
              : here?.id ?? null;
      const afterId =
        kind === 'chapter' || (kind === 'scene' && !inChapter)
          ? top?.id ?? null
          : inChapter
            ? chain[chain.length - 2]?.id ?? null
            : beside
              ? here?.id ?? null
              : null;
      const made = addItem(current, id, { parentId, afterId, kind });
      if (made.itemId) {
        // Typed into straight away: outlining is typing, not form-filling (§8).
        queueMicrotask(() => {
          setSelected(made.itemId);
          setEditing(made.itemId);
        });
      }
      return made.file;
    });
  };

  // Keyboard first (§8). Tab and Shift+Tab indent where they are not being
  // used to leave a field, and the arrows walk the outline.
  const onKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!outline || !selected) return;
    const at = rows.findIndex((row) => row.item.id === selected);

    if (event.key === 'Tab') {
      event.preventDefault();
      write((current, id) => (event.shiftKey ? outdentItem : indentItem)(current, id, selected, levels));
      return;
    }
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && (event.altKey || event.metaKey)) {
      event.preventDefault();
      write((current, id) => nudgeItem(current, id, selected, event.key === 'ArrowUp' ? -1 : 1));
      return;
    }
    // Return and the bare arrows belong to the box the caret is in, which
    // knows where the caret is standing; the list only handles what happens
    // outside one — a linked row, or a click on the list itself.
    if (editing) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const to = rows[at + (event.key === 'ArrowUp' ? -1 : 1)];
      if (to) setSelected(to.item.id);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const here = findOutlineItem(outline, selected);
      add(...(isWordProcessor(file.project.format) ? nextAfterInDocument(here) : nextAfter(here)));
    }
  };

  if (!open) return null;

  return (
    <div className={page ? 'outliner as-page' : 'outliner'} role={page ? 'region' : 'dialog'} aria-label={t('Outliner')}>
      <header className="outliner-bar">
        <h2>{t('Outliner')}</h2>
        <RoomFormat format={file.project.format} />
        {outline ? <span className="muted small">{outline.name}</span> : null}

        <span className="toolbar-spacer" />

        {outline ? (
          <>
            {/* The kinds are the format's, and this is the list — a second
                one written out by hand was still offering a textbook a
                Character, a Setting and a Prop long after §14 said it
                should not. */}
            {kindsFor(file.project.format)['chapter'] ? (
              <button
                type="button"
                className="tool"
                title={t('A chapter: a page that announces the subject, and the sections under it. Always at the top level')}
                onClick={() => add('chapter')}
              >
                {t('+ Chapter')}
              </button>
            ) : null}
            {/* A document's rows are its headings (addendum 42 §9): one
                beside the chosen row, or one under it, which is a level
                down in the document. */}
            {isWordProcessor(file.project.format) ? (
              <>
                <button type="button" className="tool" title={t('A heading beside the chosen row, at its level')} onClick={() => add('heading', true)}>
                  {t('+ Heading')}
                </button>
                <button
                  type="button"
                  className="tool"
                  disabled={!chosen}
                  title={chosen ? t('A heading under {row}, a level down', { row: chosen.title || t('the selected row') }) : t('Choose a row to put it under')}
                  onClick={() => add('heading')}
                >
                  {t('+ Subheading')}
                </button>
              </>
            ) : (
            <button
              type="button"
              className="tool"
              title={t('{thing}: the primary unit. Always at the top level', { thing: t(nouns.unit) })}
              onClick={() => add('scene')}
            >
              + {t(nouns.unit)}
            </button>
            )}
            {Object.keys(kindsFor(file.project.format))
              .filter((kind) => kind !== 'scene' && kind !== 'chapter' && kind !== 'heading')
              .map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="tool"
                  disabled={!chosen}
                  title={
                    chosen
                      ? t('{thing} under {row}', { thing: t(nameOf(kind, file.project.format)), row: chosen.title || t('the selected row') })
                      : t('Choose a row to put it under')
                  }
                  onClick={() => add(kind)}
                >
                  + {t(nameOf(kind, file.project.format))}
                </button>
              ))}

            <span className="outliner-gap" />

            {/* Both act on the selection, one row or many, from here and
                nowhere else (addendum 19 §3, §4). Add to track is promotion
                under Ken's name for it — onto the first track, and so into
                the manuscript, the unit being one thing seen from two places.
                There is no × on a row, so Delete is the only way out. */}
            {toolbar}
            {promotion ? (
            <button
              type="button"
              className="tool"
              disabled={!sendable}
              title={
                sendable
                  ? t('Put the chosen {units} on the first track — and in the {manuscript} — with their {subs}', { units: t(nouns.unitPlural).toLowerCase(), manuscript: t(nouns.manuscript).toLowerCase(), subs: t(nouns.subPlural).toLowerCase() })
                  : t('Choose a {unit} or {sub} that is not already on the track', { unit: t(nouns.unit).toLowerCase(), sub: t(nouns.sub).toLowerCase() })
              }
              onClick={() =>
                write((current, id) => picked.reduce((file2, one) => promoteRow(file2, id, one).file, current))
              }
            >
              {t('Add to track')}
            </button>
            ) : null}
            {/* **Add all to track** (from Ken: *take everything that's missing
                and that you've added and put it in the track where it's
                supposed to be*). Every red dot, in the outline's order. */}
            {promotion ? (
              <button
                type="button"
                className="tool"
                disabled={missing === 0 && outOfStep === 0}
                title={
                  missing === 0 && outOfStep === 0
                    ? t('Everything in the outline is in the track, in the outline’s order')
                    : `${t('Put the {count} not in the track yet on the track, each where it belongs', { count: missing })}${outOfStep > 0 ? t(', and move {count} already there to match the outline', { count: outOfStep }) : ''}`
                }
                onClick={() => {
                  if (!outline) return;
                  // Worked out once, here, so the message says what this click did.
                  const result = promoteAll(file, outline.id);
                  onUpdate(() => result.file);
                  const refused = refusedRows(result.file, outline.id);
                  const name = (item: OutlineItem) => `“${item.title.trim() || kindName(item.kind, file.project.format)}”`;
                  setSentToSculptor(false);
                  setPlacedSay(
                    refused.length === 0
                      ? result.added > 0
                        ? t('Added {count} to the track, in the outline’s order.', { count: result.added })
                        : t('The track now follows the outline’s order.')
                      : `${t('Added {count}. {refused} could not go:', { count: result.added, refused: refused.length })} ${refused
                          .slice(0, 3)
                          .map((one) => `${name(one.item)} — ${t(one.why)}`)
                          .join('; ')}${refused.length > 3 ? t('; and {count} more', { count: refused.length - 3 }) : ''}.`,
                  );
                }}
              >
                {t('Add all to track')}{missing > 0 ? ` (${missing})` : ''}
              </button>
            ) : null}
            {onSendRows ? (
              <button
                type="button"
                className="tool"
                disabled={picked.length === 0}
                title={picked.length === 0 ? t('Choose a row first') : t('Send the chosen rows, with everything under them, to a project')}
                onClick={() =>
                  onSendRows(picked.flatMap((id) => (outline ? [findOutlineItem(outline, id)].filter((one): one is OutlineItem => one !== null) : [])))
                }
              >
                {t('Send…')}
              </button>
            ) : null}
            {/* **Send to the Sculptor** (from Ken, December 2026): the chosen
                rows, with everything under them, as cards on the board. */}
            {promotion ? (
              <button
                type="button"
                className="tool"
                disabled={picked.length === 0}
                title={picked.length === 0 ? t('Choose a row first') : t('Put the chosen rows, with everything under them, on the Sculptor’s board as cards')}
                onClick={() => {
                  if (!outline) return;
                  const sent = sendRowsToSculptor(file, outline, picked);
                  onUpdate(() => sent.file);
                  setPlacedSay(
                    sent.made === 0
                      ? t('Those are on the Sculptor’s board already.')
                      : sent.already > 0
                        ? t('Sent {count} to the Sculptor; {already} were on its board already.', { count: sent.made, already: sent.already })
                        : sent.made === 1
                          ? t('Sent 1 card to the Sculptor.')
                          : t('Sent {count} cards to the Sculptor.', { count: sent.made }),
                  );
                  setSentToSculptor(true);
                }}
              >
                {t('Send to Sculptor')}
              </button>
            ) : null}
            <button
              type="button"
              className="tool danger"
              disabled={picked.length === 0}
              title={picked.length === 0 ? t('Choose a row first') : t('Take the chosen rows out of the outline')}
              onClick={() => setRemoving(true)}
            >
              {t('Delete')}
            </button>

            <span className="outliner-gap" />

            <button
              type="button"
              className="ghost small"
              title={t('Fold everything')}
              onClick={() => write((current, id) => foldAll(current, id, true))}
            >
              {t('Collapse all')}
            </button>
            <button
              type="button"
              className="ghost small"
              title={t('Unfold everything')}
              onClick={() => write((current, id) => foldAll(current, id, false))}
            >
              {t('Expand all')}
            </button>

            <input
              className="outline-search"
              type="search"
              placeholder={t('Search the outline')}
              aria-label={t('Search the outline')}
              value={filter.query ?? ''}
              onChange={(event) => setFilter((current) => ({ ...current, query: event.target.value }))}
            />
            <select
              aria-label={t('Show only')}
              value={filter.kinds?.[0] ?? ''}
              onChange={(event) =>
                setFilter((current) => ({ ...current, kinds: event.target.value ? [event.target.value] : [] }))
              }
            >
              <option value="">{t('Everything')}</option>
              {Object.keys(kindsFor(file.project.format)).map((kind) => (
                <option key={kind} value={kind}>
                  {kindName(kind, file.project.format)}s
                </option>
              ))}
            </select>

            {/*
              How the rows are named (addendum 19 §10). It stands beside the
              filter because this is where a writer is looking at the names,
              and it **casts the words** rather than drawing them differently
              — so the sentence under it says how many rows a press would
              rename, a setting that reaches work somebody did being one that
              has to say so before it is pressed.
            */}
            <select
              aria-label={t('How the rows are named')}
              className="outline-case"
              title={describeOutlineCase(file, outlineCaseOf(file))}
              value={outlineCaseOf(file)}
              onChange={(event) => {
                const how = event.target.value as OutlineCase;
                onUpdate((current) => setOutlineCase(current, how));
              }}
            >
              {OUTLINE_CASES.map((how) => (
                <option key={how} value={how}>
                  {t(OUTLINE_CASE_WORDS[how])}
                </option>
              ))}
            </select>

            {tally ? (
              <span className="muted small">
                {filtering ? `${t('{count} found', { count: found.hits.size })} · ` : ''}
                {isWordProcessor(file.project.format)
                  ? tally.rows === 1 ? t('1 row') : t('{count} rows', { count: tally.rows })
                  : `${t('{count} {unit}', { count: tally.scenes, unit: t(tally.scenes === 1 ? nouns.unit : nouns.unitPlural).toLowerCase() })} · ${tally.rows === 1 ? t('1 row') : t('{count} rows', { count: tally.rows })}`}
              </span>
            ) : null}

            {outlines.length > 1 && !pinned ? (
              <select
                aria-label={t('Which outline')}
                value={outline.id as string}
                onChange={(event) => setOutlineId(event.target.value)}
              >
                {outlines.map((candidate) => (
                  <option key={candidate.id as string} value={candidate.id as string}>
                    {candidate.name}
                  </option>
                ))}
              </select>
            ) : null}

            {/* Two ways out, and they are different things (§12 stage 9): a
                document to take into a room, and the characters to paste into
                whatever the writer already works in. */}
            <span className="outliner-gap" />
            {onPrint ? (
              <button
                type="button"
                className="ghost small"
                title={t('The whole outline as a document, folded rows and all')}
                onClick={() => onPrint(outline.id as string)}
              >
                {t('Print…')}
              </button>
            ) : null}
            {onExport ? (
              <button
                type="button"
                className="ghost small"
                title={t('Save it as a PDF')}
                onClick={() => onExport(outline.id as string)}
              >
                {t('PDF…')}
              </button>
            ) : null}
            <button
              type="button"
              className="ghost small"
              title={t('The outline as indented text, on the clipboard')}
              onClick={() => void copyAsText()}
            >
              {copied ? t('Copied') : t('Copy')}
            </button>
          </>
        ) : null}

        {onPopOut ? <PopOutButton what="the Outliner" onPopOut={onPopOut} /> : null}
        {onSaveAs ? <RoomSave file={file} onSaveAs={onSaveAs} /> : null}
        <button
          type="button"
          className="room-exit"
          onClick={onClose}
          aria-label={t('Close the Outliner')}
          title={page ? t('To the {manuscript}', { manuscript: t(nouns.manuscript) }) : t('Leave the Outliner')}
        >
          {t('Exit')}
        </button>
      </header>

      {placedSay ? (
        <p className="outline-placed" role="status">
          {placedSay}
          {sentToSculptor && onOpenSculptor ? (
            <button type="button" className="ghost small" onClick={onOpenSculptor}>
              {t('Open the Sculptor')}
            </button>
          ) : null}
          <button type="button" className="ghost small" aria-label={t('Dismiss')} onClick={() => { setPlacedSay(null); setSentToSculptor(false); }}>
            ×
          </button>
        </p>
      ) : null}

      {/* What can be done to more than one row at once (§8). It appears only
          when there is more than one, because a strip of bulk actions over a
          single row is a strip of things already in the panel. */}
      {picked.length > 1 ? (
        <div className="outline-bulk" role="toolbar" aria-label={t('The rows you have chosen')}>
          <span className="muted small">{tr('{length} rows', { length: picked.length })}</span>
          <select
            aria-label={t('How far along they are')}
            value=""
            onChange={(event) => {
              const status = event.target.value;
              if (status) write((current, id) => setRowsStatus(current, id, picked, status));
            }}
          >
            <option value="">{t('Mark them…')}</option>
            {['planned', 'in_progress', 'written', 'revised'].map((status) => (
              <option key={status} value={status}>
                {status.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ghost small"
            onClick={() => write((current, id) => picked.reduce((file2, one) => indentItem(file2, id, one, levels), current))}
          >
            {t('Move in')}
          </button>
          <button
            type="button"
            className="ghost small"
            onClick={() => write((current, id) => picked.reduce((file2, one) => outdentItem(file2, id, one, levels), current))}
          >
            {t('Move out')}
          </button>
          {/* Sending and deleting are the toolbar's now (addendum 19 §3, §4),
              where they work the same for one row as for nine; this strip
              keeps only what makes sense for several at once. */}
          <button type="button" className="ghost small" onClick={() => setAlsoPicked(new Set())}>
            {t('Done')}
          </button>
        </div>
      ) : null}

      <div className="outliner-body">
        {/* §3: the shelf lives *inside* the Outliner rather than beside it.
            Two full-window overlays cannot be side by side, and a drag cannot
            cross two windows that are not both on screen — so this is the only
            place the thing being asked for can actually happen. */}
        <ResearchShelf
          file={file}
          from="outline"
          reveal={reveal}
          chosenRow={
            chosen
              ? {
                  place: { kind: 'plan', itemId: chosen.id },
                  label: `${numbers.get(chosen.id as string) ?? ''} ${rowTitle(file, chosen) || kindName(chosen.kind, file.project.format)}`.trim(),
                }
              : null
          }
          onOpenNote={(item) => setRewriting(item.id)}
          notes={phone.notes}
          notesError={phone.error}
          onCarry={(held) => {
            carrying.current = held;
            setCarryingAny(held !== null);
            if (held === null) {
              edge.current = 0;
              setOver(null);
            }
          }}
        />

        {/* A note off the shelf, rewritten beside the original and added under
            the row it was sorted into (addendum 28 §9). */}
        <NoteRewrite
          file={file}
          item={rewriteItem}
          currentBeatId={null}
          onClose={() => setRewriting(null)}
          onUpdate={onUpdate}
          addTo={
            rewriteItem && rewriteParent
              ? {
                  under: `${numbers.get(rewriteParent.id as string) ?? ''} ${rowTitle(file, rewriteParent) || kindName(rewriteParent.kind, file.project.format)}`.trim(),
                  choices: addChoices(rewriteParent.kind, levels, file.project.format),
                  onAdd: (kind) =>
                    write((current, id) => addNoteToOutline(current, rewriteItem.id, id, rewriteParent.id, kind).file),
                }
              : null
          }
        />

        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          className={carryingAny ? 'outline-list dragging' : 'outline-list'}
          ref={listRef}
          role="tree"
          tabIndex={0}
          onKeyDown={onKey}
          onDragOver={onListDragOver}
        >
          {rows.length === 0 ? (
            <p className="muted empty-state">
              {tr('Nothing yet. Start with a {unit} — or a note, if what you have is a thought rather than a {unit}. Everything here is a plan until you send it to the {manuscript}.', { unit: nouns.unit.toLowerCase(), manuscript: nouns.manuscript.toLowerCase() })}
            </p>
          ) : null}

          {rows.map((row) => (
            <Fragment key={row.item.id as string}>
            <Row
              format={file.project.format}
              key={row.item.id as string}
              row={row}
              lineage={lineage.get(row.item.id as string) ?? []}
              number={numbers.get(row.item.id as string) ?? ''}
              title={rowTitle(file, row.item)}
              linked={row.item.source?.type === 'research_item'}
              promoted={promotedOf(file, row.item) !== null}
              level={outline ? trackLevelOf(outline, row.item) : null}
              wordsOut={wordsNotInBook(file, row.item)}
              selected={selected === row.item.id}
              picked={alsoPicked.has(row.item.id as string)}
              hit={filtering && found.hits.has(row.item.id as string)}
              editing={editing === row.item.id}
              onSelect={(how) => choose(row.item.id, how)}
              pickedCount={picked.length}
              onOpen={onOpenRow ? () => onOpenRow(row.item) : undefined}
              go={
                onGoToWriting && outline && selected === row.item.id
                  ? canWriteRow(file, outline, row.item.id)
                    ? () => {
                        // A section with no subsection yet gets its first
                        // one, heading hidden, to write in (from Ken, 14 November).
                        const place = writingPlaceForRow(file, outline, row.item.id);
                        if (!place) return;
                        if (place.made) onUpdate(() => place.file);
                        onGoToWriting(place.beatId);
                      }
                    : null
                  : undefined
              }
              onEdit={(on) => {
                setEditing(on ? row.item.id : null);
                // Cast the name when the writer leaves the box, never while
                // they are in it: a transform run on every keystroke fights
                // the caret, and the only honest moment to tidy somebody's
                // typing is when they have finished it (§10).
                if (!on) write((current, id) => castRowName(current, id, row.item.id));
              }}
              onTitle={(title) => write((current, id) => updateItem(current, id, row.item.id, { title }))}
              onFold={() =>
                write((current, id) => updateItem(current, id, row.item.id, { collapsed: !row.item.collapsed }))
              }
              onNudge={(direction) => write((current, id) => nudgeItem(current, id, row.item.id, direction))}
              onIndent={(deeper) =>
                write((current, id) => (deeper ? indentItem : outdentItem)(current, id, row.item.id, levels))
              }
              onEnter={() => {
                setSelected(row.item.id);
                add(...nextAfter(row.item), row.item.id);
              }}
              onStep={(direction) => {
                const at = rows.findIndex((entry) => entry.item.id === row.item.id);
                const to = rows[at + direction];
                if (to) setSelected(to.item.id);
              }}
              dragging={dragging === row.item.id}
              zone={over?.id === row.item.id ? over.zone : null}
              onDragStart={() => {
                carrying.current = { kind: 'row', id: row.item.id };
                setDragging(row.item.id);
                setCarryingAny(true);
              }}
              onDragEnd={() => {
                carrying.current = null;
                edge.current = 0;
                setDragging(null);
                setCarryingAny(false);
                setOver(null);
              }}
              onDragOver={(zone) => {
                if (!canDrop(row.item.id)) return null;
                setOver((current) =>
                  current?.id === row.item.id && current.zone === zone ? current : { id: row.item.id, zone },
                );
                // Research off the shelf is **copied** in — it stays on the
                // shelf — and a row is **moved**. Saying the wrong one is not
                // cosmetic: a drop whose effect the source did not allow is
                // cancelled by the browser and never happens at all.
                return carrying.current?.kind === 'row' ? 'move' : 'copy';
              }}
              onDragLeave={() => setOver((current) => (current?.id === row.item.id ? null : current))}
              onDrop={(zone) => {
                drop(row.item.id, zone);
                carrying.current = null;
                edge.current = 0;
                setDragging(null);
                setCarryingAny(false);
                setOver(null);
              }}
            />
            {/* The row's own words, under it, folded with it (from Ken: *you
                need to be able to collapse each individual chapter, section,
                subsection, and note*). A note worked in from the shelf
                carries its rewrite here. */}
            {row.item.body.trim() && !row.item.collapsed ? (
              <div
                className="outline-row-body"
                style={{ paddingLeft: `${8 + row.depth * STEP + 56}px` }}
                onPointerDown={() => choose(row.item.id, {})}
              >
                {row.item.body}
              </div>
            ) : null}
            </Fragment>
          ))}
        </div>

        {/* The row's own, beside the outline: its type, its status, and the
            words that are too long to sit on a line (§7, §8). */}
        <aside className="outline-detail">
          {/* What is offered, rather than what is allowed: the four §8 names
              and whatever the writer has already used elsewhere. */}
          <datalist id="outline-statuses">
            {[...new Set([...['planned', 'in progress', 'written', 'revised'], ...(outline ? statusesIn(outline) : [])])].map(
              (status) => (
                <option key={status} value={status} />
              ),
            )}
          </datalist>
          {chosen ? (
            <>
              <h3>{kindName(chosen.kind, file.project.format)}</h3>
              {chosen.source?.type === 'research_item' ? (
                <p className="small outline-from">
                  <strong>{rowTitle(file, chosen)}</strong>{t(', from the research shelf.')}{' '}
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => setReveal(chosen.source?.id as ResearchItemId)}
                  >
                    {t('Show it')}
                  </button>
                  {rowSource(file, chosen) ? null : (
                    <span className="muted"> {t('It is no longer on the shelf.')}</span>
                  )}
                </p>
              ) : (
                <label className="field">
                  <span>{t('Title')}</span>
                  <input
                    aria-label={t('The row\'s title')}
                    value={chosen.title}
                    onChange={(event) => write((current, id) => updateItem(current, id, chosen.id, { title: event.target.value }))}
                  />
                </label>
              )}
              {/* A number that is simply missing looks like a fault; one that
                  says why is a fact about the book (addendum 19 §6). */}
              {outline && whyUnnumbered(file, outline, chosen) ? (
                <p className="muted small outline-unnumbered">{whyUnnumbered(file, outline, chosen)}</p>
              ) : null}
              <label className="field">
                <span>{t('What it is')}</span>
                <select
                  aria-label={t('The row\'s type')}
                  value={kindsFor(file.project.format)[chosen.kind] ? chosen.kind : ''}
                  onChange={(event) => write((current, id) => updateItem(current, id, chosen.id, { kind: event.target.value }))}
                >
                  {/* A type nobody has heard of is kept and shown: the list is
                      a list of words, and §12 says it grows. */}
                  {!kindsFor(file.project.format)[chosen.kind] ? (
                    <option value="">{kindName(chosen.kind, file.project.format)}</option>
                  ) : null}
                  {/* A row under something cannot become a chapter (addendum
                      19 §2), and the domain would refuse it; the list says so
                      by not offering it. */}
                  {Object.keys(kindsFor(file.project.format))
                    .filter((kind) => kind !== 'chapter' || chosen.parentId === null)
                    .map((kind) => (
                      <option key={kind} value={kind}>
                        {kindName(kind, file.project.format)}
                      </option>
                    ))}
                </select>
              </label>
              {/* How far along it is (§8). A scene keeps this in its card,
                  where it is the script's own; everything else has it here. */}
              {chosen.kind === 'scene' ? null : (
                <label className="field">
                  <span>{t('How far along')}</span>
                  <input
                    aria-label={t('How far along this row is')}
                    list="outline-statuses"
                    placeholder={t('planned')}
                    value={chosen.status}
                    onChange={(event) =>
                      write((current, id) => updateItem(current, id, chosen.id, { status: event.target.value }))
                    }
                  />
                </label>
              )}

              {/* A scene's words belong to its card, which has a place for
                  them and knows whether that place is the row or the scene.
                  Two boxes over one field would be two answers to it. */}
              {chosen.kind === 'scene' ? null : (
                <label className="field">
                  <span>{t('Notes')}</span>
                  <textarea
                    aria-label={t('The row\'s notes')}
                    rows={10}
                    value={chosen.body}
                    onChange={(event) => write((current, id) => updateItem(current, id, chosen.id, { body: event.target.value }))}
                  />
                </label>
              )}

              {/* The scene card (§7): what a scene says about itself, from
                  wherever each part of it actually lives. */}
              {promotion ? <SceneCardPanel file={file} outline={outline as Outline} item={chosen} onWrite={write} /> : null}
              {rowDetail ? rowDetail(chosen) : null}

              {/* §1: a row is a plan until the writer says otherwise, and
                  saying so is this. */}
              {promotion ? (
                <Promotion
                  file={file}
                  outline={outline as Outline}
                  item={chosen}
                  onWrite={write}
                />
              ) : null}
            </>
          ) : (
            <p className="muted small">
              {t('Choose a row to write its notes. Tab and Shift+Tab move a row in and out; hold Alt with the up and down arrows to move it among the rows beside it.')}
            </p>
          )}
        </aside>
      </div>

      {/* The question before anything goes (addendum 19 §4), in the Sculptor's
          own dress: what is chosen, what goes with it, and — where a chosen
          row is already real — that the writing stays whatever is pressed.
          A promoted row is offered unbinding instead of deletion, which is
          addendum 06 §10 reached by a new button. */}
      {going && going.rows > 0 ? (
        <div className="sculpt-card-veil" role="presentation" onClick={() => setRemoving(false)}>
          <div
            className="sculpt-sure-dialog"
            role="alertdialog"
            aria-label={rowsRemovalQuestion(going)}
            onClick={(event) => event.stopPropagation()}
          >
            <h3>{rowsRemovalQuestion(going)}</h3>
            {rowsRemovalComfort(going, nouns.manuscript) ? (
              <p className="muted small">{rowsRemovalComfort(going, nouns.manuscript)}</p>
            ) : null}
            <div className="sculpt-sure-row">
              <button type="button" className="button" onClick={() => setRemoving(false)}>
                {going.titles.length === 1 ? t('Keep it') : t('Keep them')}
              </button>
              {going.promoted > 0 ? (
                <button
                  type="button"
                  className="ghost"
                  title={t('Leave the rows where they are and let go of what they stand for in the {manuscript}', { manuscript: t(nouns.manuscript).toLowerCase() })}
                  onClick={() => {
                    write((current, id) => picked.reduce((file2, one) => unpromoteRow(file2, id, one), current));
                    setRemoving(false);
                  }}
                >
                  {going.promoted === 1 ? t('Just unbind it') : t('Just unbind them')}
                </button>
              ) : null}
              <button
                type="button"
                className="ghost danger"
                onClick={() => {
                  setSelected(null);
                  setAlsoPicked(new Set());
                  setRemoving(false);
                  write((current, id) => removeItems(current, id, picked));
                }}
              >
                {going.rows > 1 ? t('Delete all {count}', { count: going.rows }) : t('Delete it')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The scene card (addendum 06 §7).
 *
 * **Lightweight, collapsible, and empty until it is filled in** — an
 * unanswered field is not a gap to be nagged about, so nothing here is marked
 * as missing and nothing is required.
 *
 * Each part of it is edited where it lives. While the row is a plan there is a
 * synopsis and a status and no more, because that is all a plan has. Once it
 * is in the script the number, the purpose, the point of view and the track
 * appear, and they are **the scene's own fields, shown here rather than copied
 * here** — so promotion adds to the card rather than moving it, and there is
 * never a second copy to keep in step.
 */
function SceneCardPanel({
  file,
  outline,
  item,
  onWrite,
}: {
  file: ProjectFile;
  outline: Outline;
  item: OutlineItem;
  onWrite(mutate: (current: ProjectFile, id: Outline['id']) => ProjectFile): void;
}) {
  useLanguage();
  const [open, setOpen] = useState(true);
  const card = sceneCardOf(file, outline, item);
  if (!card) return null;

  const unitId = item.boundUnitId;
  const toScript = (patch: Parameters<typeof updateUnit>[2]) => {
    if (unitId) onWrite((current) => updateUnit(current, unitId, patch));
  };

  return (
    <section className="scene-card">
      <h4>
        <button type="button" className="ghost small" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾' : '▸'} {t('The scene')}
        </button>
        <span className="muted">
          {card.beats === 1 ? t('1 {sub}', { sub: subWords(file.project.format).sub }) : t('{count} {subs}', { count: card.beats, subs: subWords(file.project.format).subs })}
          {card.number ? ` · ${card.number}` : ''}
        </span>
      </h4>

      {open ? (
        <>
          {card.inScript ? (
            <label className="field">
              <span>{t('Number')}</span>
              <input
                aria-label={t('The scene\'s number')}
                placeholder={t('Sc. 14')}
                value={card.number ?? ''}
                onChange={(event) => toScript({ sequenceLabel: event.target.value })}
              />
            </label>
          ) : null}

          <label className="field">
            <span>{t('Synopsis')}</span>
            <textarea
              aria-label={t('What happens in the scene')}
              rows={3}
              placeholder={t('what happens, in a line')}
              value={card.synopsis}
              onChange={(event) =>
                card.inScript
                  ? toScript({ summary: event.target.value })
                  : onWrite((current, id) => updateItem(current, id, item.id, { body: event.target.value }))
              }
            />
          </label>

          {card.inScript && unitId ? (
            <>
              <label className="field">
                <span>{t('Why it is in the script')}</span>
                <input
                  aria-label={t('The scene\'s purpose')}
                  value={card.purpose ?? ''}
                  onChange={(event) => onWrite((current) => setSceneGrid(current, unitId, { purpose: event.target.value }))}
                />
              </label>
              <label className="field">
                <span>{t('Point of view')}</span>
                <input
                  aria-label={t('Whose eyes the scene is seen through')}
                  value={card.pov ?? ''}
                  onChange={(event) => onWrite((current) => setSceneGrid(current, unitId, { pov: event.target.value }))}
                />
              </label>
              <label className="field">
                <span>{t('Status')}</span>
                <select
                  aria-label={t('How far along the scene is')}
                  value={card.status}
                  onChange={(event) => toScript({ status: event.target.value as 'outline' })}
                >
                  {(['outline', 'drafting', 'draft_complete', 'revised', 'final'] as const).map((state) => (
                    <option key={state} value={state}>
                      {state.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>
              {card.track ? <p className="muted small">{tr('In the {name} track.', { name: card.track.name })}</p> : null}
            </>
          ) : (
            <label className="field">
              <span>{t('Status')}</span>
              <input
                aria-label={t('How far along the scene is')}
                placeholder={t('planned')}
                value={card.status}
                onChange={(event) => onWrite((current, id) => updateItem(current, id, item.id, { status: event.target.value }))}
              />
            </label>
          )}
        </>
      ) : null}
    </section>
  );
}

/**
 * A plan, or a scene (addendum 06 §6).
 *
 * **A statement of fact and one control, never a form.** A row that is still a
 * plan offers the one move that makes it real; a row that is in the script
 * says which scene it is and offers to let go. A row that can never be either
 * — a Note, an Idea, a Character — says so rather than showing a button that
 * does nothing.
 */
function Promotion({
  file,
  outline,
  item,
  onWrite,
}: {
  file: ProjectFile;
  outline: Outline;
  item: OutlineItem;
  onWrite(mutate: (current: ProjectFile, id: Outline['id']) => ProjectFile): void;
}) {
  useLanguage();
  const kind = promoteKindIn(outline, item);
  const promoted = promotedOf(file, item);
  const refusal = canPromote(file, outline, item);
  const step = useMemo(
    () => (isPromoted(item) ? rowOutOfStep(file, outline, item.id) : null),
    [file, outline, item],
  );

  if (kind === null) {
    return (
      <p className="muted small outline-promotion">
        {t('Planning. {thing} is something to know while the {unit} is written, and it stays here when it is.', { thing: currentLanguage() === 'en' ? article(nameOf(item.kind, file.project.format)) : t(nameOf(item.kind, file.project.format)).toLowerCase(), unit: t(nounsFor(file.project.format).unit).toLowerCase() })}
      </p>
    );
  }

  const nouns = nounsFor(file.project.format);
  const passage = trackLevelOf(outline, item) === 'beneath';
  const what = t(kind === 'unit' ? nouns.unit : kind === 'chapter' ? 'Chapter' : passage ? 'Passage' : nouns.sub).toLowerCase();
  const subs = t(nouns.subPlural).toLowerCase();
  const sub = t(nouns.sub).toLowerCase();
  const units = t(nouns.unitPlural).toLowerCase();
  const unit = t(nouns.unit).toLowerCase();
  const manuscript = t(nouns.manuscript).toLowerCase();

  if (promoted) {
    // A numbered book says *1.2 Refraction*, and the number is the reading
    // rather than the stored label (addendum 16 §15).
    const name =
      promoted.kind === 'unit'
        ? numberedTitle(numberOfUnit(file, promoted.unit.id), promoted.unit.title, t('Untitled')) ||
          `${promoted.unit.sequenceLabel || ''} ${promoted.unit.title || t('Untitled')}`.trim()
        : promoted.kind === 'beat'
          ? numberedTitle(numberOfSub(file, promoted.beat.id), promoted.beat.title, t('Untitled'))
          : promoted.marker.title.trim() || t('Untitled');
    // What a chapter covers is read off the markers every time (addendum 19
    // §2): move a section into the stretch and the count follows.
    const covers = promoted.kind === 'marker' ? divisionSpan(file, promoted.marker.id).length : 0;
    return (
      <section className="outline-promotion in-script">
        <p className="small">
          <span className="outline-real in" /> {t('This is the {what}', { what })} <em>{name}</em>
          {t(', in the {manuscript}', { manuscript })}
          {promoted.kind === 'marker'
            ? covers === 1
              ? t(' — a page before one {unit}', { unit })
              : t(' — a page before {count} {units}', { count: covers, units })
            : ''}
          {t('. Rename it here or there and it is renamed in both.')}
        </p>
        {step ? (
          <p className="small outline-step">
            {step.outlineFirst
              ? t('In the outline it comes before {other}; in the {manuscript} it comes after.', { other: step.otherTitle, manuscript })
              : t('In the outline it comes after {other}; in the {manuscript} it comes before.', { other: step.otherTitle, manuscript })}{' '}
            <button
              type="button"
              className="ghost small"
              onClick={() => onWrite((current, id) => followOutline(current, id, item.id))}
            >
              {t('Move the {what} to match', { what })}
            </button>
          </p>
        ) : null}
        <button
          type="button"
          className="ghost small"
          onClick={() => onWrite((current, id) => unpromoteRow(current, id, item.id))}
        >
          {t('Take it out of the {manuscript}', { manuscript })}
        </button>
      </section>
    );
  }

  const beats = outlineChildren(outline, item.id).filter((child) => child.kind === 'beat').length;
  const sections = outlineChildren(outline, item.id).filter((child) => child.kind === 'scene').length;
  const existing = kind === 'unit' ? promotableUnits(file, item.id) : [];
  /** What comes with it: a scene's beats, a chapter's sections. */
  const brings =
    kind === 'unit' && beats > 0
      ? t('{count} {unit}', { count: beats, unit: beats === 1 ? sub : subs })
      : kind === 'chapter' && sections > 0
        ? sections === 1
          ? t('its {unit}', { unit })
          : t('its {count} {units}', { count: sections, units })
        : '';

  return (
    <section className="outline-promotion">
      <p className="muted small">{t('A plan. It lives only in the outline.')}</p>

      {refusal === null ? (
        <button
          type="button"
          className="ghost small"
          title={
            kind === 'unit'
              ? `${t('Put this {what} in the {manuscript}', { what, manuscript })}${brings ? t(', with its {things}', { things: brings }) : ''}`
              : kind === 'chapter'
                ? t('Put {things} in the {manuscript}, then the chapter page on the first', { things: brings, manuscript })
                : t('Put this {sub} into its {unit}', { sub, unit })
          }
          onClick={() => onWrite((current, id) => promoteRow(current, id, item.id).file)}
        >
          {t('Add to track')}
          {brings ? t(' — and {things}', { things: brings }) : ''}
        </button>
      ) : (
        <p className="muted small">
          {refusal === 'its scene is still a plan'
            ? t('A {sub} lives inside a {unit}, so this one can go in as soon as the {unit} above it does.', { sub, unit })
            : refusal === 'there is no track to put a scene in'
              ? t('There is no plot track to put a {unit} in yet.', { unit })
              : refusal === 'a chapter starts on a section, and this one has none yet'
                ? t('A chapter starts on a {unit}, and this one has none yet. Put one under it first.', { unit })
                : t(refusal)}
        </p>
      )}

      {existing.length > 0 ? (
        <label className="field">
          <span>{t('or it already exists')}</span>
          <select
            aria-label={t('Bind this row to a {unit}', { unit })}
            value=""
            onChange={(event) => {
              const unitId = event.target.value;
              if (!unitId) return;
              onWrite((current, id) => bindRow(current, id, item.id, unitId as unknown as StructuralUnitId));
            }}
          >
            <option value="">{t('Choose the {unit} it is…', { unit })}</option>
            {existing.map((unit) => (
              <option key={unit.id as string} value={unit.id as string}>
                {numberedTitle(
                  numberOfUnit(file, unit.id) || unit.sequenceLabel,
                  unit.title,
                  t('Untitled ({thing})', { thing: t(nouns.unit).toLowerCase() }),
                )}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </section>
  );
}

/**
 * What Return makes after a row: another of what this is, beside it.
 *
 * Two exceptions, and they are the same exception. A scene's Return makes a
 * **beat** under it, because nobody writes two scene names in a row and a
 * scene with nothing in it is what you have just finished naming; a chapter's
 * Return makes a **section** under it for the same reason — a chapter is a
 * page, and the writing begins at its first section (addendum 19 §2).
 */
/**
 * What Return makes after a row: **another of the same kind, right after it**
 * (from Ken: *if you select a chapter, section or subsection and hit Enter it
 * gives you another, and if you hit Tab then it moves in to section or
 * subsection*). It went one level in — a chapter made a section, a section a
 * subsection — and as that row's *last* child, so on a row with anything
 * under it the new one appeared at the bottom of the branch, out of sight of
 * where the writer was typing. Going in is Tab's job.
 */
const nextAfter = (here: OutlineItem | null): [kind: string, beside: boolean] => {
  if (!here) return ['beat', false];
  return [here.kind, true];
};

/** In a document, Return after a heading is another heading beside it; after anything else, one like it. */
const nextAfterInDocument = (here: OutlineItem | null): [kind: string, beside: boolean] =>
  here ? [here.kind, true] : ['heading', true];

/**
 * A row and everything above it, up to the top: the row first, the topmost
 * last. What `add` reads to find the scene a row is inside, or the chapter.
 */
const chainOf = (outline: Outline, item: OutlineItem): OutlineItem[] => {
  const chain = [item];
  let walk = item;
  for (let step = 0; walk.parentId !== null && step <= outline.items.length; step += 1) {
    const parent = findOutlineItem(outline, walk.parentId);
    if (!parent) break;
    chain.push(parent);
    walk = parent;
  }
  return chain;
};

/**
 * One row: its mark, its title, and the controls that only appear on it.
 *
 * The title is an input rather than text so renaming is typing rather than
 * opening something (§8), and the indentation is padding rather than nesting
 * so every row is a sibling in the DOM — which is what lets the list be walked
 * with the arrow keys.
 */
function Row({
  format,
  row,
  level,
  lineage = [],
  number,
  title,
  linked,
  promoted,
  wordsOut,
  selected,
  picked,
  pickedCount = 1,
  hit,
  editing,
  onSelect,
  onOpen,
  go,
  onEdit,
  onTitle,
  onFold,
  onNudge,
  onIndent,
  onEnter,
  onStep,
  dragging,
  zone,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  /** So a row names its own kind the way this format names it (§14). */
  format: ProjectFormat;
  row: OutlineRow;
  /** Where the row lands on the track by its depth (from Ken, 11 November); `beneath` is its subsection's list. */
  level?: 'chapter' | 'unit' | 'beat' | 'beneath' | null;
  /** The kinds of the rows above this one, outermost first, for the coloured guides. */
  lineage?: ReadonlyArray<string>;
  /** `1.2` where this book numbers its divisions, `''` everywhere else. */
  number: string;
  /** Read through to the shelf where the row references research (§5). */
  title: string;
  linked: boolean;
  /** In the script, so the row wears the badge (§6). */
  promoted: boolean;
  /** The row has words of its own that are not in the manuscript yet: a yellow dot. */
  wordsOut: boolean;
  selected: boolean;
  /** One of several chosen at once (§8). */
  picked: boolean;
  /** How many rows are picked in all, so pressing one of several keeps the group. */
  pickedCount?: number;
  /** What the search was actually looking for, as against a parent along for the ride. */
  hit: boolean;
  /** A double-click: where the host has somewhere to go for this row (addendum 42 §9). */
  onOpen?(): void;
  /** Go to where this row is written: a function, null where it is not on the track yet, absent where there is no Go. */
  go?: (() => void) | null;
  editing: boolean;
  onSelect(how: { add?: boolean; through?: boolean }): void;
  onEdit(on: boolean): void;
  onTitle(title: string): void;
  onFold(): void;
  onNudge(direction: -1 | 1): void;
  onIndent(deeper: boolean): void;
  /** Return from inside the box: the next row, never a line break. */
  onEnter(): void;
  /** An arrow off the end of the box: the row above or below. */
  onStep(direction: -1 | 1): void;
  /** This row is the one being carried. */
  dragging: boolean;
  /** Where the carried row would land on this one, while it is over it. */
  zone: OutlineZone | null;
  onDragStart(): void;
  onDragEnd(): void;
  /**
   * Answers how the drop would happen, or null where it cannot.
   *
   * The answer is the `dropEffect`, and it has to agree with what the thing
   * being carried allowed: a browser cancels a drop whose effect the source
   * did not permit, silently and without firing `drop` at all.
   */
  onDragOver(zone: OutlineZone): 'copy' | 'move' | null;
  onDragLeave(): void;
  onDrop(zone: OutlineZone): void;
}) {
  useLanguage();
  const { item, depth, childCount } = row;
  /** Whether this kind of row can go on the track at all, and so carries a dot. */
  // A row below a subsection goes into the book too, as a passage of it (from Ken, 15 November).
  const canGo = level === undefined ? promoteKindOf(item) !== null : level !== null;
  const beneath = level === 'beneath';
  /** A row folds where it has rows under it, or words of its own. */
  const foldable = childCount > 0 || item.body.trim().length > 0;
  const input = useRef<HTMLTextAreaElement | null>(null);
  /** A press on one of several picked rows, waiting to see if it becomes a drag. */
  const narrowOnClick = useRef(false);
  /** Whether the name is being typed in; until it is, dragging it drags the row. */
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  return (
    <div
      className={[
        'outline-row',
        `kind-${item.kind}`,
        selected ? 'selected' : '',
        picked ? 'picked' : '',
        hit ? 'hit' : '',
        linked ? 'linked' : '',
        promoted ? 'in-script' : '',
        dragging ? 'carried' : '',
        zone ? `drop-${zone}` : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ paddingLeft: `${8 + depth * STEP}px`, '--drop-indent': `${8 + depth * STEP}px` } as React.CSSProperties}
      /* A row bound to a real beat carries its id, so the hover reads the
         writing rather than the row's own name (§4c). An idea that is not on
         the track yet has no writing to show and carries nothing. */
      data-beat={item.boundBeatId ?? undefined}
      data-row={item.id as string}
      role="treeitem"
      aria-level={depth + 1}
      aria-selected={selected}
      aria-expanded={foldable ? !item.collapsed : undefined}
      // Shift, Ctrl or Cmd adds a row to the ones picked, or takes it back out
      // (from Ken: *shift click different elements and it grabs multiple*).
      // Pressing on a row that is already one of several picked keeps them
      // all — that press may be the start of dragging the lot — and a plain
      // click with no drag then narrows to this one.
      onPointerDown={(event) => {
        const add = event.metaKey || event.ctrlKey || event.shiftKey;
        if (!add && (picked || selected) && pickedCount > 1) {
          narrowOnClick.current = true;
          return;
        }
        narrowOnClick.current = false;
        onSelect({ add });
      }}
      onClick={() => {
        if (narrowOnClick.current) {
          narrowOnClick.current = false;
          onSelect({});
        }
      }}
      onDoubleClick={onOpen}
      // The whole row is the handle. A grip would be one more thing to aim at,
      // and the title is an input, so the browser leaves its text alone.
      draggable
      onDragStart={(event) => {
        narrowOnClick.current = false;
        // Something has to be set or the drag never begins; the payload the
        // handlers actually read is held by the panel (§8).
        event.dataTransfer.setData('text/plain', item.title || nameOf(item.kind, format));
        event.dataTransfer.effectAllowed = 'move';
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(event) => {
        const effect = onDragOver(zoneFor(event));
        // Only a legal target takes the drop, so an illegal one shows the
        // cursor that says so rather than lying about what will happen.
        if (!effect) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = effect;
      }}
      onDragLeave={onDragLeave}
      onDrop={(event) => {
        event.preventDefault();
        onDrop(zoneFor(event));
      }}
    >
      {/* The guides: one per level, so the eye can run back up to the parent. */}
      {Array.from({ length: depth }, (unused, level) => (
        <span
          key={level}
          className={`outline-guide tier-${lineage[level] ?? 'none'}`}
          style={{ left: `${8 + level * STEP + 7}px` }}
          aria-hidden="true"
        />
      ))}

      {/* A handle that always drags the row, even while its name is being
          typed in (from Ken: *dragging the sections around doesn't work*). */}
      <span className="outline-grip" title={t('Drag to move it, with everything under it')} aria-hidden="true">
        ⠿
      </span>
      {foldable ? (
        <button
          type="button"
          className="ghost small outline-fold"
          aria-label={item.collapsed ? t('Expand {row}', { row: item.title || t('this row') }) : t('Collapse {row}', { row: item.title || t('this row') })}
          title={
            item.collapsed
              ? childCount > 0
                ? t('{count} folded away', { count: childCount })
                : t('Its words are folded away')
              : t('Fold what is under it')
          }
          onClick={onFold}
        >
          {item.collapsed ? '▸' : '▾'}
        </button>
      ) : (
        <span className="outline-fold empty" aria-hidden="true" />
      )}

      <span className="outline-mark" title={kindName(item.kind, format)} aria-label={kindName(item.kind, format)}>
        {markOf(item.kind)}
      </span>

      {/* The number, where this book has them (addendum 16 §15). Read from
          where the row sits, so indenting it makes it 1.2.1 by itself — which
          is why it is text beside the box rather than part of what is typed
          in it. */}
      {number ? (
        <span className="outline-number" title={`${kindName(item.kind, format)} ${number}`}>
          {number}
        </span>
      ) : null}

      {/* **In the track or not, at a glance** (from Ken: *it's difficult to
          tell what's in the track and what's not… either red, and then when
          it's in the track, it turns green*). Every row that can go on the
          track carries a dot: red while it is a plan, green once it is in.
          Notes and ideas cannot go, and carry none. */}
      {beneath ? (
        // **A passage** (from Ken, 15 November): printed under its subsection
        // with no heading, listed beside the page when the subsection is open,
        // and never a box on the track.
        <span
          className={`outline-real beneath${promoted ? ' in' : ' out'}`}
          title={
            promoted
              ? t('A passage: in the page under its subsection, with no heading, and listed beside it when the subsection is open')
              : t('A passage, not in the page yet — Add to track puts it under its subsection, with no heading')
          }
          aria-label={promoted ? t('A passage, in the page') : t('A passage, not in the page yet')}
        >
          ↳
        </span>
      ) : canGo && !promoted ? (
        <span className="outline-real out" title={t('Not in the track yet — Add to track, or Add all to track')} aria-label={t('Not in the track yet')} />
      ) : wordsOut ? (
        // **Yellow: its words are not in the manuscript yet** (addendum 28
        // §10, from Ken: *if the node is still yellow, then you know the text
        // isn't in the manuscript yet*) — a note worked into the outline, or
        // a subsection in the track whose writing is still only here.
        <span
          className="outline-real wait"
          title={canGo ? t('In the track, but its words are not in the manuscript yet') : t('Its words are not in the manuscript yet')}
          aria-label={t('Not in the manuscript yet')}
        />
      ) : canGo ? (
        <span className="outline-real in" title={t('In the track')} aria-label={t('In the track')} />
      ) : null}

      {/*
        Every element sits in a box that **fits what is written in it**: two
        layers in one grid cell, the text under and the box typed in over it,
        laid out identically so the characters land on each other. The layer
        under sizes the cell, which is what makes the box grow with the words
        rather than guessing at a row count — the same way the script's lines
        are built.

        The cell hugs its content up to a line's worth of words and wraps after
        that, so a short row is a short box and a long one is a taller box of
        the same width, never a rule running off across the screen.

        A row that references research is read rather than typed: the name
        belongs to the shelf and is not the row's to change (§5), so it is a
        box with no box in it.
      */}
      <span className={linked ? 'outline-box linked' : 'outline-box'}>
        <span className="outline-ink" aria-hidden="true">
          {title || placeholderOf(item.kind, format)}
          {/* A zero-width space so a box with nothing in it still has a line's
              height, and the caret has somewhere to stand. */}
          {'\u200b'}
        </span>
        {linked ? (
          <span className="outline-read" title={t('From the research shelf. Renaming it there renames it here')}>
            {title}
          </span>
        ) : (
          <textarea
            ref={input}
            className="outline-title"
            rows={1}
            spellCheck={false}
            aria-label={t('{thing}: what it is', { thing: kindName(item.kind, format) })}
            placeholder={placeholderOf(item.kind, format)}
            value={title}
            // **The name picks the row up** (from Ken: *when you drag an
            // outline section up it won't move*). A text box drags its words
            // rather than the row it sits in, and the name is what a writer
            // grabs — so until it is being typed in, the box is draggable and
            // the drag is the row's. A click still puts the caret in it.
            draggable={!typing}
            onFocus={() => {
              setTyping(true);
              onEdit(true);
            }}
            onBlur={() => {
              setTyping(false);
              onEdit(false);
            }}
            onChange={(event) => onTitle(event.target.value)}
            onKeyDown={(event) => {
              // Return makes the next row rather than a new line inside this
              // one: the box wraps on its own, so a line break typed by hand
              // would only be a way to make a row two rows tall by accident.
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                onEnter();
                return;
              }
              // The arrows walk the outline from the ends of the box, and
              // move the caret inside it everywhere else.
              const box = event.currentTarget;
              if (event.key === 'ArrowUp' && box.selectionStart === 0 && !event.altKey) {
                event.preventDefault();
                onStep(-1);
              }
              if (event.key === 'ArrowDown' && box.selectionEnd === box.value.length && !event.altKey) {
                event.preventDefault();
                onStep(1);
              }
            }}
          />
        )}
      </span>

      {item.collapsed && childCount > 0 ? <span className="muted small outline-hidden">{childCount}</span> : null}

      {/* **Go** to where it is written (from Ken, 13 November), on the
          chosen row only, so the outline is not a column of buttons. */}
      {go !== undefined ? (
        <button
          type="button"
          className="small outline-go"
          disabled={go === null}
          title={go ? t('Open the writing screen at this point') : t('Not on the track yet: add it to the track to write it')}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            go?.();
          }}
        >
          {t('Go ▸')}
        </button>
      ) : null}

      <div className="outline-tools">
        <button type="button" className="ghost small" aria-label={t('Move {row} out', { row: item.title || t('this row') })} onClick={() => onIndent(false)}>
          ⇤
        </button>
        <button type="button" className="ghost small" aria-label={t('Move {row} in', { row: item.title || t('this row') })} onClick={() => onIndent(true)}>
          ⇥
        </button>
        <button type="button" className="ghost small" aria-label={t('Move {row} up', { row: item.title || t('this row') })} onClick={() => onNudge(-1)}>
          ↑
        </button>
        <button type="button" className="ghost small" aria-label={t('Move {row} down', { row: item.title || t('this row') })} onClick={() => onNudge(1)}>
          ↓
        </button>
        {/* No × here, on any format (addendum 19 §4). A row being built out
            is a row being clicked around, and a delete a pixel from the fold
            handle is one a writer will hit. Delete is in the toolbar, on the
            selection, and nowhere else. */}
      </div>
    </div>
  );
}
