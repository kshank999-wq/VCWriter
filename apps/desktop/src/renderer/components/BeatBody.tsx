import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import { subWords } from '../nouns';
import { offsetAtPoint, replaceRange, wordAt } from '../writing-edit';
import { isMisspelled, wordEntries } from './TextMenu';
import { Fragment, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ScriptAsidesContext, TextHighlightsContext, type TextHighlight } from './script-asides';
import { readPreference } from '../use-split';
import { createPortal } from 'react-dom';
import { WritingToolbar } from './WritingToolbar';
import { ContextMenu, type MenuEntry } from './ContextMenu';
import { CitationDialog, type CitationChoice } from './citations/CitationDialog';
import {
  dictationKind,
  startDictation,
  systemDictationKey,
  type DictationSession,
} from '../dictation';
import {
  type PassageInDraft,
  autoType,
  CHARACTER_EXTENSIONS,
  captureFromScript,
  captureToThread,
  describeThread,
  threadsInOrder,
  buriedThreadNamed,
  THREAD_RELATIONSHIPS,
  EXTENSIONS,
  EXTENSION_GROUPS,
  carriesStructure,
  castNamesForBeat,
  cueSuggestions,
  notedCast,
  nounsFor,
  hasExtension,
  withExtension,
  cuesInOrder,
  defaultElementType,
  elementTypesFor,
  MOTIF_TYPES,
  addMotif,
  addSetupPayoff,
  addSetupPoint,
  addTheme,
  appendicesOf,
  appendixCaptureOffer,
  captureToAppendix,
  captureToGlossary,
  glossaryCaptureOffer,
  partTitle,
  figuresInOrder,
  graphicsInOrder,
  groupManuscript,
  hasBookIndex,
  isInstructional,
  isProseFormat,
  headingsSoFar,
  isDual,
  layoutForFile,
  locateElement,
  markForIndex,
  newId,
  onEnter,
  onTab,
  peopleInBeat,
  placeFigure,
  readDictatedScript,
  removeFigure,
  recordPayoff,
  ref,
  retype,
  parseInlineMarks,
  reformatText,
  setDualDialogue,
  setupsBoard,
  splitBeatBefore,
  splitUnitBefore,
  tagPassage,
  themesInOrder,
  motifsInOrder,
  buriedThematicNamed,
  restoreFromGraveyard,
  styleShortcuts,
  subHeadingsUnder,
  toggleInline,
  splitInlineAt,
  autocorrectAt,
  lineTypeOf,
  setByWriter,
  withLineType,
  maySetType,
  updateBeat,
  type AssetId,
  type Beat,
  type BeatId,
  type CharacterId,
  type CharacterTraitId,
  type InlineMark,
  type InlineSpan,
  type LineType,
  type ManuscriptElement,
  type ManuscriptElementId,
  type ManuscriptElementType,
  type MotifType,
  type PageLayoutSpec,
  type ProjectFile,
  type StoryThreadId,
  type ThreadRelationship,
  type SetupPayoffId,
  type ThematicKind,
  type Typing,
  describePassageMarks,
  passageMarks,
  workingCast,
  citationByKey,
  citationOccurrences,
  insertCitation,
  tokensIn,
  plainInline,
  citationLabels,
  trailingCitation,
  withTrailingCitation,
  referencesOf,
  referenceCreator,
  formatInText,
  type ReferenceId,
  updateCitation,
  acceptHeadingSuggestion,
  cueMatches,
  advanceHeading,
  headingSlotAt,
  headingSuggestions,
  knownPlaces,
  knownTimes,
  retreatHeading,
  type HeadingPart,
} from '@vcwriter/domain';

interface BeatBodyProps {
  file: ProjectFile;
  beat: Beat;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  /** The writer put the cursor in this beat. */
  onActivate?(): void;
  /**
   * Draw it, do not let it be typed in: the draft read beside the one being
   * written (addendum 02 §19). Two live editors of the same scene is a way
   * to lose an afternoon's work.
   */
  readOnly?: boolean;
  /**
   * Element id -> printed page number, from the paginator: an element that
   * opens a page is drawn under a page rule. Null draws no page breaks.
   */
  breaks?: Map<string, number> | null;
  /** Shot detection: "ANGLE ON" becomes a shot. Off by default, as elsewhere. */
  detectShots?: boolean;
  /**
   * What an empty beat offers. Null shows nothing, which is what the Script
   * wants: a beat with no words is a blank on the page, not a button.
   */
  emptyLabel?: string | null;
  /**
   * Which of the beat's elements to draw, by index. Null draws all of them.
   *
   * The page view needs this: a printed page break falls wherever the
   * paginator puts it, which is routinely in the middle of a beat, so the
   * beat's first half is drawn on one sheet and the rest on the next. The
   * keyboard, the cue list and the element ids all still work from the whole
   * beat — only the drawing is divided.
   */
  only?: ReadonlySet<number> | null;
  /**
   * Whether to offer dictation here (spec §9).
   *
   * Off by default, and that is the whole of the reason it is a prop: the
   * Script draws every beat in the manuscript with one of these, so a control
   * rendered unconditionally appeared nine times down a short script, each
   * with its own copy of the spoken-command help. It belongs where **one**
   * beat is being written — the beat writer — and the Script says the key once
   * in its own footer instead.
   */
  dictation?: boolean;
  /**
   * Where to draw the Dictate button, when the surface has somewhere better
   * for it than the manuscript (§8c, from Ken).
   *
   * **A slot, never a second control.** Everything about hearing and laying
   * words in stays here; only where the button is *drawn* moves, so the writing
   * screen can stand it in its own chrome — off the paper — without this
   * component learning what a beat dialog is. Absent, it draws in place, which
   * is what any other surface gets.
   */
  dictationSlot?: HTMLElement | null;
  /**
   * **How the writing is set** (addendum 02 §19a, from Ken: *put a toolbar on
   * the top of the beats screen*): emphasis, and — on a prose format — how
   * the paragraph is ranged, how big it is and what ink it is in.
   *
   * It is opt-in per surface for the reason dictation is: the writing screen
   * is where somebody sets a paragraph, and the Script drawing every beat
   * with one would put a row of buttons over every scene in the script. It
   * goes through `dictationSlot` where there is one, both being tools of the
   * surface rather than of the paper.
   */
  toolbar?: boolean;
  /**
   * Lines can be picked up by a grip in the margin and dropped before or
   * after another (from Ken: placed text arrives *as a block that can be
   * dragged to the correct location*). The writing screen only.
   */
  movable?: boolean;
  /** Lines just placed from a note: drawn as one block, and dragged as one. */
  placedBlock?: ReadonlyArray<string>;
  /** The passage a room task is about, lit in the page (addendum 07 §37). */
  taskPassage?: PassageInDraft | null;
  /**
   * **Markup notes on the page** (from Ken, 13 November): each mark's words
   * lit as it was marked, with its number in a little circle at the end.
   */
  markupPlaces?: ReadonlyArray<MarkupPlace>;
  /** The host's own entries at the foot of the right-click menu: the writing screen's *Go to…* (from Ken, 14 November). */
  menuExtra?: ReadonlyArray<MenuEntry>;
}

/** One markup note, found in the draft being written. */
export interface MarkupPlace {
  number: number;
  kind: string;
  ranges: ReadonlyArray<{ elementId: string; from: number; to: number }>;
}

const NO_PLACES: ReadonlyArray<MarkupPlace> = [];

/** A character range inside one line's ink, as a DOM Range; null where the line is not drawn. */
const inkRange = (page: HTMLElement, elementId: string, from: number, to: number): Range | null => {
  const ink = page.querySelector(`[data-element-id="${elementId}"] .ink`);
  if (!ink) return null;
  const walker = document.createTreeWalker(ink, NodeFilter.SHOW_TEXT);
  let seen = 0;
  const range = document.createRange();
  let started = false;
  let last: Node | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    last = node;
    const length = node.textContent?.length ?? 0;
    if (!started && from <= seen + length) {
      range.setStart(node, Math.max(0, from - seen));
      started = true;
    }
    if (started && to <= seen + length) {
      range.setEnd(node, Math.max(0, to - seen));
      return range;
    }
    seen += length;
  }
  if (started && last) {
    range.setEnd(last, last.textContent?.length ?? 0);
    return range;
  }
  return null;
};

const MARK_KEYS: Record<string, InlineMark> = { b: 'bold', i: 'italic', u: 'underline' };

/**
 * The manuscript of one beat, editable, at the real page geometry (spec §6).
 *
 * The keyboard is the one every screenwriting program has trained into its
 * writers, and the rules live in the domain (`editing.ts`) rather than in
 * this keydown handler:
 *
 *  - **Tab** re-types the line you are on — action to a character cue, a cue
 *    to a parenthetical — and **Shift+Tab** walks back.
 *  - **Return** starts the next line in the style that continues the work.
 *  - **Ctrl/Cmd+1…9** sets the style outright; **Ctrl/Cmd+B/I/U** puts
 *    emphasis on the selection; **Ctrl/Cmd+Alt+D** prints a speech beside
 *    the one above it.
 *  - A line of action that opens with `INT.`/`EXT.`, or that reads `CUT TO:`,
 *    becomes what it plainly is.
 *  - Cues complete from the cast, offering whoever is most likely to speak
 *    next, and sluglines from the locations the script already uses.
 *
 * Emphasis is written into the text as `**bold**`, `*italic*` and
 * `_underline_` (spec §6) and drawn over the very characters being typed:
 * behind each line sits the same text with its styling applied, so what is
 * on screen is what will print without the editor having to become a rich
 * text engine.
 */

/**
 * What to say about dictating, in the button's tooltip rather than on the page
 * (spec §9, from Ken).
 *
 * **Which recogniser there is decides which of these is true**, which is the
 * same split `dictation.ts` settles by trying rather than by guessing the
 * platform: where the app hears for itself, naming a style aloud works and is
 * worth listing; where the *system* types into the field, it cannot — the app
 * has no way to tell those words from the same words typed by hand, so it must
 * not act on them, and implying otherwise would be worse than saying nothing.
 */
const dictationHelp = (kind: ReturnType<typeof dictationKind>): string =>
  kind === 'offer'
    ? [
        t('Dictate into the line the cursor is in.'),
        '',
        t('Say “Scene heading”, “Action”, “Character”, “Dialogue” or “Parenthetical” as a sentence of its own to start that kind of line.'),
      ].join('\n')
    : [
        t('This build has no speech service. Put the cursor in a line and {systemDictationKey}.', { systemDictationKey: systemDictationKey() }),
        '',
        t('Say “new line” to start the next element; Tab changes what kind it is.'),
        t('Naming a style aloud cannot work on this path.'),
      ].join('\n');

/** The microphone on the button. It fills while the recogniser is running. */
function MicrophoneGlyph({ listening }: { listening: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect
        x="6"
        y="1.5"
        width="4"
        height="8"
        rx="2"
        fill={listening ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M3.5 8a4.5 4.5 0 009 0M8 12.5V15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A selection from a place in one line to a place in another. */
interface LineSpan {
  anchor: { id: ManuscriptElementId; at: number };
  focus: { id: ManuscriptElementId; at: number };
}

/** One line's part of a copied span, with its kind, so it pastes back as what it was. */
interface CopiedLine {
  type: ManuscriptElementType;
  text: string;
  characterId: ManuscriptElement['characterId'];
  attributes: ManuscriptElement['attributes'];
}

/** The last lines copied in this window: pasted anywhere here, they come back with their kinds. */
let copiedLines: { text: string; lines: CopiedLine[] } | null = null;

/** Which beat's page drew the span on screen, so another's tidying does not take it down. */
let spanOwner: string | null = null;

/** The drop-down's last line: a source not in the library yet. */
const NEW_SOURCE = '__new-source';

export function BeatBody({
  file,
  beat,
  onUpdate,
  onActivate,
  breaks = null,
  detectShots = false,
  emptyLabel = t('Start writing this {sub}', { sub: subWords(file.project.format).sub }),
  only = null,
  readOnly = false,
  dictation = false,
  dictationSlot = null,
  toolbar = false,
  movable = false,
  placedBlock = [],
  taskPassage = null,
  markupPlaces = NO_PLACES,
  menuExtra,
}: BeatBodyProps) {
  const asides = useContext(ScriptAsidesContext);
  const highlights = useContext(TextHighlightsContext);
  const format = file.project.format;
  const layout = layoutForFile(file);
  const elementTypes = elementTypesFor(format);
  /** The lines a drag in the margin is carrying. */
  const carryingLines = useRef<string[] | null>(null);
  const [dropAt, setDropAt] = useState<{ id: string; before: boolean } | null>(null);
  /** Move lines, keeping their order, to before or after another line. */
  const moveLines = (ids: readonly string[], targetId: string, before: boolean) => {
    if (ids.includes(targetId)) return;
    onUpdate((current) => {
      const live = current.beats.find((one) => one.id === beat.id);
      if (!live) return current;
      const all = live.manuscript.elements;
      const moving = all.filter((one) => ids.includes(one.id as string));
      const rest = all.filter((one) => !ids.includes(one.id as string));
      const at = rest.findIndex((one) => (one.id as string) === targetId);
      if (at === -1 || moving.length === 0) return current;
      const index = before ? at : at + 1;
      const elements = [...rest.slice(0, index), ...moving, ...rest.slice(index)];
      return {
        ...current,
        beats: current.beats.map((one) => (one.id === beat.id ? { ...one, manuscript: { ...one.manuscript, elements } } : one)),
      };
    });
  };
  const shortcuts = useMemo(() => styleShortcuts(format), [format]);

  /**
   * What is already anchored to each line (addendum 25 §7).
   *
   * **A reading, so a mark cannot outlive its pin**: cutting the passage or
   * taking the pin off takes the mark with nothing run. It is every anchored
   * kind rather than the Character Creator's alone — a mark that showed
   * characterization and stayed silent beside a themed paragraph would be one
   * that lies about what it means.
   */
  const marks = useMemo(() => passageMarks(file, beat), [file, beat]);

  const [focusId, setFocusId] = useState<ManuscriptElementId | null>(null);
  const [selection, setSelection] = useState<{ id: ManuscriptElementId; start: number; end: number } | null>(null);
  const inputs = useRef(new Map<ManuscriptElementId, HTMLTextAreaElement>());
  /** The page, for lighting a task's passage in its lines' ink (addendum 07 §37). */
  const pageRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const registry = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
    const HighlightCtor = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!registry || !HighlightCtor) return undefined;
    const name = 'vcw-task-passage';
    if (!taskPassage || !pageRef.current) {
      registry.delete(name);
      return undefined;
    }
    // The ink under each line carries the same characters as its box, so a
    // character offset is found by walking the ink's text.
    const ranges: Range[] = [];
    for (const want of taskPassage.ranges) {
      const ink = pageRef.current.querySelector(`[data-element-id="${want.elementId}"] .ink`);
      if (!ink) continue;
      const walker = document.createTreeWalker(ink, NodeFilter.SHOW_TEXT);
      let seen = 0;
      const range = document.createRange();
      let started = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const length = node.textContent?.length ?? 0;
        if (!started && want.from <= seen + length) {
          range.setStart(node, Math.max(0, want.from - seen));
          started = true;
        }
        if (started && want.to <= seen + length) {
          range.setEnd(node, Math.max(0, want.to - seen));
          ranges.push(range);
          break;
        }
        seen += length;
      }
    }
    registry.set(name, new HighlightCtor(...ranges));
    return () => {
      registry.delete(name);
    };
  }, [taskPassage, beat.manuscript]);

  /** Where each markup note's circle stands on the page. */
  const [badges, setBadges] = useState<Array<{ number: number; top: number; left: number }>>([]);
  useEffect(() => {
    const registry = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
    const HighlightCtor = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    const names = ['vcw-markup-highlight', 'vcw-markup-underline', 'vcw-markup-strike', 'vcw-markup-note'];
    const page = pageRef.current;
    const draw = () => {
      if (!page) return;
      const lit: Record<string, Range[]> = Object.fromEntries(names.map((name) => [name, []]));
      const next: Array<{ number: number; top: number; left: number }> = [];
      const origin = page.getBoundingClientRect();
      for (const place of markupPlaces) {
        const name =
          place.kind === 'highlight' || place.kind === 'underline' || place.kind === 'strike'
            ? `vcw-markup-${place.kind}`
            : 'vcw-markup-note';
        let end: Range | null = null;
        for (const want of place.ranges) {
          const range = inkRange(page, want.elementId, want.from, want.to);
          if (!range) continue;
          if (want.to > want.from) lit[name]!.push(range);
          end = range;
        }
        if (!end) continue;
        // A page with no layout (a test's) has no boxes to measure: the
        // circle stands at the top corner rather than not at all.
        const rects = typeof end.getClientRects === 'function' ? end.getClientRects() : null;
        const box =
          rects && rects.length > 0
            ? rects[rects.length - 1]!
            : typeof end.getBoundingClientRect === 'function'
              ? end.getBoundingClientRect()
              : { top: origin.top + 7, right: origin.left - 1 };
        next.push({ number: place.number, top: box.top - origin.top - 11, left: box.right - origin.left - 3 });
      }
      if (registry && HighlightCtor) {
        for (const name of names) {
          if (lit[name]!.length > 0) registry.set(name, new HighlightCtor(...lit[name]!));
          else registry.delete(name);
        }
      }
      setBadges(next);
    };
    draw();
    if (!page || markupPlaces.length === 0) return () => names.forEach((name) => registry?.delete(name));
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => draw());
    watch?.observe(page);
    return () => {
      watch?.disconnect();
      names.forEach((name) => registry?.delete(name));
    };
  }, [markupPlaces, beat.manuscript]);

  /**
   * **The line the toolbar acts on** (addendum 02 §19a).
   *
   * It is the line the cursor was last **in**, kept rather than read off the
   * document's focus, because pressing a button in the toolbar takes focus
   * off the writing — so a toolbar that asked *what is focused now* would
   * find itself. It is remembered on the way in and left standing on the way
   * out, which is what lets a writer press **Centred** and then **18 pt**
   * without clicking back into the paragraph between them.
   */
  const [atLine, setAtLine] = useState<ManuscriptElementId | null>(null);

  /**
   * Right-clicked writing, waiting to be made into characterization (addendum
   * 08 §7). The passage is taken at the moment of the click, because the menu
   * takes focus off the line and the selection with it.
   */
  const [caught, setCaught] = useState<{
    x: number;
    y: number;
    elementId: ManuscriptElementId;
    text: string;
    /** Where the cursor was, or the end of what was picked: where a citation goes. */
    at?: number;
    /** The line as it was, and what was selected in it, for the editing items. */
    value?: string;
    from?: number;
    to?: number;
    /** The character under the pointer, where it could be found. */
    point?: number | null;
    /** The box itself, to give the caret back to. */
    box?: HTMLTextAreaElement;
    /**
     * A selection across lines, as it stood when the menu opened. Kept here
     * because pressing the menu is a press off the page, which lets the span
     * go before the item acts — so Cut and Copy acted on nothing.
     */
    span?: LineSpan | null;
  } | null>(null);
  const [filing, setFiling] = useState<{ elementId: ManuscriptElementId; text: string } | null>(null);
  /**
   * A citation being inserted at a place in a line, or one already there being
   * changed (addendum 43). `at` is where the marker goes: after what was
   * picked. A citation already in the line is known by its token's span.
   */
  const [citing, setCiting] = useState<{ elementId: ManuscriptElementId; at: number; key?: string; start?: number; end?: number } | null>(null);
  /** The same passage, on its way into the book's index (addendum 10 §6). */
  const [indexing, setIndexing] = useState<{ elementId: ManuscriptElementId; text: string } | null>(null);
  /** *Add to the glossary* / *to the appendix* (§17b), the index's two fellows. */
  const [collecting, setCollecting] = useState<{ kind: 'glossary' | 'appendix'; text: string } | null>(null);
  /** And on its way into a setup or a payoff (the Setups & Payoffs spec §4). */
  const [planting, setPlanting] = useState<{ text: string } | null>(null);
  /** And under a theme or a motif (addendum 12 §4). */
  const [tagging, setTagging] = useState<{ elementId: ManuscriptElementId; text: string } | null>(null);
  /** And into a narrative thread (addendum 15 §11). */
  const [threading, setThreading] = useState<{ elementId: ManuscriptElementId; text: string } | null>(null);
  /** Which line a figure is going in after (addendum 16 §9). */
  const [placing, setPlacing] = useState<{ elementId: ManuscriptElementId } | null>(null);

  /**
   * Dictation (spec §9), and *which* dictation depends on where this is
   * running — see `dictation.ts`. In Electron the recogniser is the operating
   * system's, so there is no session to hold and the button is a reminder of
   * the key; in the browser preview the page drives one itself.
   */
  const listening = useRef<DictationSession | null>(null);
  const [dictating, setDictating] = useState(false);
  const [heard, setHeard] = useState('');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  /** Where dictated words are going: the line that had focus when it started. */
  const spokenInto = useRef<ManuscriptElementId | null>(null);
  const kind = dictationKind();

  // Nothing should still be listening after the writer has left the beat.
  useEffect(
    () => () => {
      listening.current?.stop();
      listening.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!focusId) return;
    const input = inputs.current.get(focusId);
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
    setFocusId(null);
  }, [focusId, beat.manuscript.elements.length]);

  // A selection put back after an edit that moved it — emphasis, mainly.
  useEffect(() => {
    if (!selection) return;
    const input = inputs.current.get(selection.id);
    if (input) {
      input.focus();
      input.setSelectionRange(selection.start, selection.end);
    }
    setSelection(null);
  }, [selection]);

  const elements = beat.manuscript.elements;
  const items = useMemo(() => groupManuscript(elements), [elements]);

  /**
   * The manuscript as it stands *right now*.
   *
   * A recogniser's handlers are registered once, when listening starts, so
   * everything they close over is frozen at that render — and a writer speaks
   * more than one sentence. Reading through this rather than the captured
   * `elements` is what stops the second utterance overwriting the first.
   */
  const latest = useRef(elements);
  latest.current = elements;

  /** SmartType for a character cue: the names that start with what is typed. */
  const [cueAt, setCueAt] = useState<{ id: ManuscriptElementId; pick: number; shut: boolean } | null>(null);

  /**
   * Who to offer while a cue is being typed: the beat's own speakers first,
   * least-recent of them ahead of whoever just spoke, then the rest of the
   * cast. Each of the likeliest few is offered with its extensions too.
   */
  const cues = useMemo(() => {
    // The cast in the order the headings put them — and in a series, this
    // episode's own cast first (addendum 02 §16, §17) — then every name that
    // has actually been typed anywhere in the project.
    // The cue being typed is left out: half-typed, it is not a name yet, and
    // read as the last speaker it would turn the order upside down.
    const typing = cueAt?.id ?? null;
    const without = (segment: typeof beat.manuscript) =>
      typing ? { ...segment, elements: segment.elements.filter((one) => one.id !== typing) } : segment;
    const everyone = [
      ...castNamesForBeat(file, beat.id),
      ...file.beats.flatMap((candidate) => cuesInOrder(without(candidate.manuscript))),
    ];
    const suggestions = cueSuggestions(everyone, cuesInOrder(without(beat.manuscript)));
    return [
      ...suggestions,
      ...suggestions.slice(0, 3).flatMap((name) => CHARACTER_EXTENSIONS.map((extension) => `${name} ${extension}`)),
    ];
  }, [file, beat.id, beat.manuscript, cueAt?.id]);

  // Tab beside a name asks which voice this is. The menu is open for one
  // element at a time, and once it has been offered for that cue the next Tab
  // walks on to the parenthetical rather than asking again.
  const [extensionsFor, setExtensionsFor] = useState<ManuscriptElementId | null>(null);
  /**
   * **SmartType for scene headings** (from Ken: *you start to type and it gives
   * you options … just like in Final Draft*): the line the caret is in, where
   * in it, which offer is picked, and whether Escape put the list away. The
   * rules — which part, what to offer, what Tab does — are the domain's
   * (`scene-heading.ts`); this only draws the list and answers the keys.
   */
  const [slugAt, setSlugAt] = useState<{ id: ManuscriptElementId; caret: number; pick: number; shut: boolean } | null>(null);
  const typingId = slugAt?.id ?? null;
  const known = useMemo(
    () => ({ places: knownPlaces(file, typingId as string | null), times: knownTimes(file, typingId as string | null) }),
    [file.beats, file.locations, typingId],
  );
  const slugOffers = (element: ManuscriptElement, caret: number) =>
    element.type === 'scene_heading' && element.text.length > 0 ? headingSuggestions(headingSlotAt(element.text, caret), known) : [];
  const offered = useRef<Set<string>>(new Set());

  const setElements = (next: ManuscriptElement[]) => {
    onUpdate((current) => updateBeat(current, beat.id, { manuscript: { elements: next } }));
  };

  const updateElement = (id: ManuscriptElementId, patch: Partial<ManuscriptElement>) => {
    // Through `latest` rather than the captured list, because dictation reaches
    // here from handlers registered a render ago: mapping over the manuscript
    // as it was would drop every element spoken into being since.
    setElements(latest.current.map((element) => (element.id === id ? { ...element, ...patch } : element)));
  };

  const makeElement = (type: ManuscriptElementType): ManuscriptElement => ({
    id: newId<ManuscriptElementId>(),
    type,
    text: '',
    characterId: null,
    attributes: {},
  });

  const insertAfter = (index: number, type: ManuscriptElementType) => {
    // A new parenthetical arrives with its brackets, ready to be typed into.
    const made = retype('', type, type);
    const element = { ...makeElement(type), text: made.text };
    const next = [...elements];
    next.splice(index + 1, 0, element);
    setElements(next);
    if (made.text.length > 0) setSelection({ id: element.id, start: made.caret, end: made.caret });
    else setFocusId(element.id);
  };

  /** This line cut at the caret into two of its own style (see Return, below). */
  const splitAt = (element: ManuscriptElement, index: number, start: number, end: number) => {
    const text = element.text.slice(0, start) + element.text.slice(end);
    if (start === 0) {
      const above = { ...makeElement(element.type), characterId: element.characterId, attributes: element.attributes };
      const next = [...elements];
      next.splice(index, 1, above, { ...element, text });
      setElements(next);
      setSelection({ id: element.id, start: 0, end: 0 });
      return;
    }
    const cut = splitInlineAt(text, start);
    const second = { ...makeElement(element.type), text: cut.after, characterId: element.characterId, attributes: element.attributes };
    const next = [...elements];
    next.splice(index, 1, { ...element, text: cut.before }, second);
    setElements(next);
    setSelection({ id: second.id, start: 0, end: 0 });
  };

  const removeAt = (index: number) => {
    const previous = elements[index - 1];
    setElements(elements.filter((_, position) => position !== index));
    if (previous) setFocusId(previous.id);
  };

  /**
   * A keystroke's verdict: a new line in that style, or this line re-typed.
   *
   * Re-typing carries the text across in the shape the new style wants it —
   * which for a parenthetical means inside its brackets, with the caret
   * between them, as Final Draft does it.
   */
  const applyTyping = (typing: Typing, element: ManuscriptElement, index: number) => {
    if (typing.newLine) {
      insertAfter(index, typing.type);
      return;
    }
    becomes(element, typing.type);
  };

  /** This line, re-typed as another style, with its punctuation put right. */
  const becomes = (element: ManuscriptElement, type: ManuscriptElementType) => {
    const made = retype(element.text, element.type, type);
    updateElement(element.id, made.text === element.text ? { type } : { type, text: made.text });
    setSelection({ id: element.id, start: made.caret, end: made.caret });
  };

  /** Text as it is typed, and the style the line turns out to be. */
  const writeText = (element: ManuscriptElement, text: string) => {
    // A line break that arrives *in* the text was never a keypress: the system's
    // dictation typing "new line" into the field, rather than Return, which is
    // handled on keydown and never fires here. Left alone it would bury a whole
    // scene inside one action paragraph, so it goes the way a paste goes.
    if (text.includes('\n')) {
      const index = latest.current.findIndex((one) => one.id === element.id);
      if (index >= 0 && layIn(element, index, text)) return;
    }

    const become = autoType(format, element.type, text, { detectShots });
    updateElement(element.id, become ? { text, type: become } : { text });
  };

  /** Dictated words added to the line being written, with a space between. */
  const join = (current: string, spoken: string): string => {
    const words = spoken.trim();
    if (words.length === 0) return current;
    if (current.length === 0) return words;
    return `${current}${current.endsWith(' ') ? '' : ' '}${words}`;
  };

  /**
   * Dictation becoming typed elements (spec §9).
   *
   * `readDictatedScript` in the domain decides what was said; this only lays it
   * out. The first run continues the line being written — dictation is mostly
   * words, not commands — and every style the writer names after that starts a
   * new element, so a scene spoken in one breath arrives as a slugline, action,
   * a cue and a speech rather than as one paragraph.
   *
   * Returns false when there was nothing structural in it, so the caller can
   * treat it as the ordinary edit it is.
   */
  const layIn = (element: ManuscriptElement, index: number, spoken: string): boolean => {
    if (!carriesStructure(spoken, format)) return false;

    const parts = readDictatedScript(spoken, format);
    if (parts.length === 0) return false;

    const next = [...latest.current];
    let at = index;
    let carry: ManuscriptElementType = element.type;
    let last: ManuscriptElementId = element.id;

    parts.forEach((part, position) => {
      const type = part.type ?? carry;
      carry = type;

      // The first run belongs to the line already open — either because it was
      // spoken straight into it, or because that line is empty and waiting for
      // whatever style was named.
      const continues = position === 0 && (!part.starts || element.text.trim().length === 0);

      if (continues) {
        const words = part.starts ? part.text : join(element.text, part.text);
        next[at] = { ...element, type, text: retype(words, element.type, type).text };
        return;
      }

      const made = { ...makeElement(type), text: retype(part.text, type, type).text };
      at += 1;
      next.splice(at, 0, made);
      last = made.id;
    });

    setElements(next);
    setFocusId(last);
    // Dictation carries on into the line it just made, not back into the one
    // the writer started from — otherwise the second half of a scene lands on
    // top of the first.
    spokenInto.current = last;
    return true;
  };

  /**
   * Text pasted from somewhere else arrives as typed elements rather than as
   * one block to re-type by hand: the reformat tool reads the sluglines,
   * cues and speeches out of it (`reformat.ts`). A paste with nothing to
   * read — a phrase, a single line — is left to the ordinary paste.
   */
  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>, element: ManuscriptElement, index: number) => {
    const pasted = event.clipboardData.getData('text/plain');
    if (pasted.trim().length === 0 || !pasted.includes('\n')) return;
    // Lines copied from this program come back as the kinds of line they were.
    if (pasteLines(element, index, event.currentTarget.selectionStart, event.currentTarget.selectionEnd, pasted)) {
      event.preventDefault();
      return;
    }
    const parts = reformatText(pasted, format);
    if (parts.length <= 1) return;

    event.preventDefault();
    const input = event.currentTarget;
    const before = element.text.slice(0, input.selectionStart);
    const after = element.text.slice(input.selectionEnd);
    const made = parts.map((part) => ({ ...makeElement(part.type), text: part.text }));

    const next = [...elements];
    const at = before.trim().length > 0 ? index + 1 : index;
    if (before.trim().length > 0) next[index] = { ...element, text: before };
    next.splice(at, before.trim().length > 0 ? 0 : 1, ...made);
    if (after.trim().length > 0) {
      next.splice(at + made.length, 0, { ...makeElement(element.type), text: after });
    }

    setElements(next);
    const last = made[made.length - 1];
    if (last) setFocusId(last.id);
  };

  /**
   * Where dictated words land: the line the writer left the cursor in, or the
   * last line of the beat. Never a line chosen for them silently — if the beat
   * is empty, one is made first, so there is always somewhere visible for the
   * words to appear.
   */
  const speakingInto = (): { element: ManuscriptElement; index: number } | null => {
    const now = latest.current;
    const wanted = spokenInto.current;
    const at = wanted ? now.findIndex((one) => one.id === wanted) : -1;
    if (at >= 0) return { element: now[at] as ManuscriptElement, index: at };
    if (now.length === 0) return null;
    return { element: now[now.length - 1] as ManuscriptElement, index: now.length - 1 };
  };

  const hearWords = (spoken: string) => {
    const target = speakingInto();
    if (!target) return;
    if (layIn(target.element, target.index, spoken)) return;
    writeText(target.element, join(target.element.text, spoken));
  };

  const toggleDictation = () => {
    if (dictating) {
      listening.current?.stop();
      listening.current = null;
      setDictating(false);
      setHeard('');
      return;
    }

    // Somewhere for the words to go before any are heard.
    if (elements.length === 0) {
      insertAfter(-1, defaultElementType(format));
      setVoiceNote(t('Start again once the first line is there.'));
      return;
    }

    const focused = [...inputs.current.entries()].find(([, node]) => node === document.activeElement);
    spokenInto.current = focused?.[0] ?? null;

    const started = startDictation({
      onFinal: (chunk) => {
        setHeard('');
        hearWords(chunk);
      },
      onInterim: setHeard,
      onError: (message) => {
        setVoiceNote(message);
        setDictating(false);
      },
      onEnd: () => {
        setHeard('');
        setDictating(false);
      },
    });

    if (!started) {
      setVoiceNote(t('No speech service in this build — {systemDictationKey} and dictate into the line.', { systemDictationKey: systemDictationKey() }));
      return;
    }
    listening.current = started;
    setVoiceNote(null);
    setDictating(true);
  };

  /** The character cue the given element speaks under, if it is in a speech. */
  const cueFor = (index: number): ManuscriptElement | null => {
    for (let position = index; position >= 0; position -= 1) {
      const candidate = elements[position] as ManuscriptElement;
      if (candidate.type === 'character') return candidate;
      if (candidate.type !== 'dialogue' && candidate.type !== 'parenthetical') return null;
    }
    return null;
  };

  const toggleDual = (index: number) => {
    const cue = cueFor(index);
    if (!cue) return;
    onUpdate((current) => setDualDialogue(current, beat.id, cue.id, !isDual(cue)));
  };

  /**
   * Emphasis, put on from the toolbar (addendum 02 §19a).
   *
   * **This is the act the keys run**, lifted out so that the two doors are
   * one answer: `toggleInline` on the selection, the text written back, the
   * selection put where the marks left it. Where the cursor is a caret
   * rather than a range the marks go round nothing and the caret lands
   * between them, which is what somebody pressing **B** before typing means.
   */
  // Citations, on a book that cites (addendum 43): each token drawn as its marker.
  const cites = isInstructional(file.project.format);
  // Each token's label: its footnote marker, or an author-date citation's short form.
  const markers = useMemo(() => (cites ? citationLabels(file) : null), [cites, file]);

  /** Open Insert Citation for the line the cursor is in, at the cursor or after what is picked. */
  const citeHere = () => {
    const id = atLine;
    const input = id ? inputs.current.get(id) : undefined;
    if (!id || !input || readOnly) return;
    setCiting({ elementId: id, at: input.selectionEnd });
  };

  /** The citation the cursor is inside, if it is inside one: a click on a marker opens it. */
  const citationAtCaret = (element: ManuscriptElement, caret: number) =>
    tokensIn(element.text).find((token) => caret > token.start && caret < token.end) ?? null;

  const placeCitation = (choice: CitationChoice) => {
    if (!citing) return;
    const element = latest.current.find((one) => one.id === citing.elementId);
    if (!element) {
      setCiting(null);
      return;
    }
    const existing = citing.key ? citationByKey(file, citing.key) : null;
    if (existing) {
      onUpdate((current) => updateCitation(current, existing.id, choice));
    } else {
      // A new record, made here so its token is known now; a token whose record
      // was lost gets a new one in the same place.
      const made = insertCitation(file, choice);
      onUpdate((current) => ({ ...current, citations: [...current.citations, made.citation] }));
      const start = citing.start ?? citing.at;
      const end = citing.end ?? citing.at;
      const text = `${element.text.slice(0, start)}${made.token}${element.text.slice(end)}`;
      updateElement(element.id, { text });
      setSelection({ id: element.id, start: start + made.token.length, end: start + made.token.length });
    }
    setCiting(null);
  };

  /** A block quote's source: chosen from the library, read author-date or in the book's style, with its page. */
  const quoteSource = (element: ManuscriptElement) => {
    const at = trailingCitation(element.text);
    const citation = at ? citationByKey(file, at.key) : null;
    const library = referencesOf(file);
    const name = (one: (typeof library)[number]) => {
      const who = referenceCreator(one) || t('Unknown');
      const year = /\d{4}/.exec(one.date)?.[0];
      return `${who}${year ? `, ${year}` : ''} — ${one.title || t('Untitled')}`.slice(0, 90);
    };
    const choose = (value: string) => {
      if (value === NEW_SOURCE) {
        setCiting({ elementId: element.id, at: element.text.length });
        return;
      }
      if (!value) return;
      if (citation) {
        onUpdate((current) => updateCitation(current, citation.id, { referenceId: value as ReferenceId }));
        return;
      }
      const made = insertCitation(file, { referenceId: value as ReferenceId, form: 'author-date' });
      onUpdate((current) => ({ ...current, citations: [...current.citations, made.citation] }));
      updateElement(element.id, { text: withTrailingCitation(element.text, made.token) });
    };
    return (
      <div className={citation ? 'quote-source' : 'quote-source needs'}>
        <select aria-label={t('Source of this quote')} value={citation ? (citation.referenceId as string) : ''} onChange={(event) => choose(event.target.value)}>
          {citation ? null : <option value="">{t('Needs citation')}</option>}
          {library.map((one) => (
            <option key={one.id} value={one.id}>
              {name(one)}
            </option>
          ))}
          <option value={NEW_SOURCE}>{t('New source in the library…')}</option>
        </select>
        {citation ? (
          <>
            <select
              aria-label={t('How the citation reads')}
              value={citation.form}
              onChange={(event) => onUpdate((current) => updateCitation(current, citation.id, { form: event.target.value as 'style' | 'author-date' }))}
            >
              <option value="author-date">{t('Author and date')}</option>
              <option value="style">{t('The book’s citation style')}</option>
            </select>
            <span className="quote-reads">
              Reads:{' '}
              {(() => {
                const source = file.references.find((one) => one.id === citation.referenceId);
                if (!source) return 'source missing';
                return citation.form === 'author-date' ? formatInText(source, citation, 'apa') : t('a note in the book’s citation style');
              })()}
            </span>
            <label className="quote-page">
              <span>{t('Page')}</span>
              <input
                aria-label={t('Page')}
                placeholder="—"
                value={citation.locator}
                onChange={(event) => onUpdate((current) => updateCitation(current, citation.id, { locatorKind: 'page', locator: event.target.value }))}
              />
            </label>
          </>
        ) : null}
      </div>
    );
  };

  /** Take a citation's marker out of its line; the source stays in the library. */
  const removeCitation = () => {
    if (!citing || citing.start === undefined || citing.end === undefined) return;
    const element = latest.current.find((one) => one.id === citing.elementId);
    if (element) {
      updateElement(element.id, { text: `${element.text.slice(0, citing.start)}${element.text.slice(citing.end)}` });
      setSelection({ id: element.id, start: citing.start, end: citing.start });
    }
    setCiting(null);
  };

  const markLine = (mark: InlineMark) => {
    const id = atLine;
    const element = id ? latest.current.find((one) => one.id === id) : undefined;
    const input = id ? inputs.current.get(id) : undefined;
    if (!element || !input || readOnly) return;
    const edit = toggleInline(element.text, input.selectionStart, input.selectionEnd, mark);
    updateElement(element.id, { text: edit.text });
    setSelection({ id: element.id, start: edit.selectionStart, end: edit.selectionEnd });
  };

  /**
   * How the line the cursor is in is set (addendum 02 §19a). `withLineType` is
   * the one writer of those attributes, and **null clears rather than
   * writing a default**, so a paragraph put back to the book's own carries
   * nothing at all and prints exactly as it did before anybody touched it.
   */
  const typeLine = (patch: Partial<LineType>) => {
    const id = atLine;
    const element = id ? latest.current.find((one) => one.id === id) : undefined;
    if (!element || readOnly) return;
    const set = withLineType(element, patch);
    updateElement(element.id, { attributes: set.attributes });
    // The caret goes back where it was: a press on the toolbar is not a
    // reason for a writer to lose their place in the sentence.
    const input = inputs.current.get(element.id);
    if (input) setSelection({ id: element.id, start: input.selectionStart, end: input.selectionEnd });
  };

  // ------------------------------------------------------------ across lines
  /**
   * **Selecting across lines** (from Ken, 21 November: *you have a heading, a
   * paragraph, block quote… you need to be able to highlight all of those,
   * copy and paste those to another beat… drag and highlight all those and be
   * able to cut, paste*). Each line is a box of its own, so the browser's
   * selection stops at its edge; this is the selection that does not: from a
   * place in one line to a place in another, drawn over the ink, and cut,
   * copied, pasted or deleted as one. A drag that leaves its line starts it;
   * Shift+click on another line extends to it; Ctrl/Cmd+A twice takes the lot.
   */
  const [span, setSpan] = useState<LineSpan | null>(null);
  const spanRef = useRef<LineSpan | null>(null);
  spanRef.current = span;
  const dragFrom = useRef<{ id: ManuscriptElementId; at: number; fresh: boolean } | null>(null);

  /** The span in reading order: the first line and place, and the last. */
  const ordered = (one: LineSpan) => {
    const order = latest.current;
    const a = order.findIndex((element) => element.id === one.anchor.id);
    const f = order.findIndex((element) => element.id === one.focus.id);
    if (a < 0 || f < 0) return null;
    return a < f || (a === f && one.anchor.at <= one.focus.at)
      ? { from: { index: a, at: one.anchor.at }, to: { index: f, at: one.focus.at } }
      : { from: { index: f, at: one.focus.at }, to: { index: a, at: one.anchor.at } };
  };

  /** What the span holds: each line's part of it, with its kind. */
  const spanned = (one: LineSpan): CopiedLine[] => {
    const at = ordered(one);
    if (!at) return [];
    return latest.current.slice(at.from.index, at.to.index + 1).map((element, offset) => {
      const index = at.from.index + offset;
      const start = index === at.from.index ? at.from.at : 0;
      const end = index === at.to.index ? at.to.at : element.text.length;
      return { type: element.type, text: element.text.slice(start, end), characterId: element.characterId, attributes: element.attributes };
    });
  };

  /** Take the span out: the first line keeps what was before it, joined to what was after it in the last. */
  const removeSpan = (one: LineSpan): { id: ManuscriptElementId; at: number } | null => {
    const at = ordered(one);
    if (!at) return null;
    const order = latest.current;
    const first = order[at.from.index]!;
    const last = order[at.to.index]!;
    const joined = first.text.slice(0, at.from.at) + last.text.slice(at.to.at);
    const next = [...order.slice(0, at.from.index), { ...first, text: joined }, ...order.slice(at.to.index + 1)];
    setElements(next);
    setSpan(null);
    setSelection({ id: first.id, start: at.from.at, end: at.from.at });
    return { id: first.id, at: at.from.at };
  };

  const copySpan = (one: LineSpan) => {
    const lines = spanned(one);
    const text = lines.map((line) => plainInline(line.text)).join('\n');
    copiedLines = { text, lines };
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  };

  /** Lines copied here, put in at the caret as the kinds of line they were; false where the clipboard holds something else. */
  const pasteLines = (element: ManuscriptElement, index: number, start: number, end: number, pasted: string): boolean => {
    if (!copiedLines || copiedLines.text !== pasted || copiedLines.lines.length < 2) return false;
    const made = copiedLines.lines.map((line) => ({ ...makeElement(line.type), text: line.text, characterId: line.characterId, attributes: line.attributes }));
    const before = element.text.slice(0, start);
    const after = element.text.slice(end);
    const next = [...latest.current];
    const at = before.trim().length > 0 ? index + 1 : index;
    if (before.trim().length > 0) next[index] = { ...element, text: before };
    next.splice(at, before.trim().length > 0 ? 0 : 1, ...made);
    if (after.trim().length > 0) next.splice(at + made.length, 0, { ...makeElement(element.type), text: after });
    setElements(next);
    const tail = made[made.length - 1];
    if (tail) setSelection({ id: tail.id, start: tail.text.length, end: tail.text.length });
    return true;
  };

  // A drag that leaves its line becomes a span; one that comes back is the line's own selection again.
  useEffect(() => {
    const move = (event: PointerEvent) => {
      const from = dragFrom.current;
      if (!from || (event.buttons & 1) === 0) return;
      const under = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-element-id]') as HTMLElement | null;
      const id = under?.dataset['elementId'] as ManuscriptElementId | undefined;
      if (!id || !latest.current.some((element) => element.id === id)) return;
      if (id === from.id) {
        if (spanRef.current) setSpan(null);
        return;
      }
      const box = inputs.current.get(id);
      const element = latest.current.find((one) => one.id === id)!;
      const down = latest.current.findIndex((one) => one.id === id) > latest.current.findIndex((one) => one.id === from.id);
      // Where the press was, as the first line's own selection says once the
      // drag has left it: its start going down, its end going up.
      const first = inputs.current.get(from.id);
      if (from.fresh && first) {
        from.at = down ? first.selectionStart : first.selectionEnd;
        from.fresh = false;
      }
      // That line's own selection would draw over ours.
      first?.setSelectionRange(from.at, from.at);
      const point = box ? offsetAtPoint(box, event.clientX, event.clientY) : null;
      setSpan({ anchor: { id: from.id, at: from.at }, focus: { id, at: point ?? (down ? element.text.length : 0) } });
    };
    const up = () => {
      const from = dragFrom.current;
      dragFrom.current = null;
      // A span made: the first line keeps only a caret, so its own selection draws nothing.
      if (from && spanRef.current) inputs.current.get(from.id)?.setSelectionRange(from.at, from.at);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, []);

  // The span drawn over the ink, as the page's own selection colour.
  useEffect(() => {
    const registry = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
    const HighlightCtor = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    const page = pageRef.current;
    if (!registry || !HighlightCtor || !page) return undefined;
    // One name, as the stylesheet must spell it; only the beat that drew the span takes it down.
    const name = 'vcw-span';
    const at = span ? ordered(span) : null;
    if (!at) {
      if (spanOwner === (beat.id as string)) {
        registry.delete(name);
        spanOwner = null;
      }
      return undefined;
    }
    spanOwner = beat.id as string;
    const ranges: Range[] = [];
    latest.current.slice(at.from.index, at.to.index + 1).forEach((element, offset) => {
      const index = at.from.index + offset;
      const start = index === at.from.index ? at.from.at : 0;
      const end = index === at.to.index ? at.to.at : element.text.length;
      const range = end > start ? inkRange(page, element.id as string, start, end) : null;
      if (range) ranges.push(range);
    });
    registry.set(name, new HighlightCtor(...ranges));
    return () => {
      if (spanOwner === (beat.id as string)) registry.delete(name);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [span, elements]);

  // A press anywhere but this page's lines lets the span go, so no key typed elsewhere acts on it.
  useEffect(() => {
    if (!span) return undefined;
    const away = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (!pageRef.current?.contains(event.target as Node)) setSpan(null);
    };
    window.addEventListener('pointerdown', away, true);
    return () => window.removeEventListener('pointerdown', away, true);
  }, [span]);

  // The keys, while a span is there: copy, cut, paste, delete, or type over it.
  useEffect(() => {
    if (!span) return undefined;
    const keys = (event: KeyboardEvent) => {
      const one = spanRef.current;
      if (!one) return;
      const chord = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (chord && key === 'c') {
        event.preventDefault();
        copySpan(one);
        return;
      }
      if (chord && key === 'x') {
        event.preventDefault();
        copySpan(one);
        removeSpan(one);
        return;
      }
      if (chord && key === 'v') {
        event.preventDefault();
        const caret = removeSpan(one);
        void navigator.clipboard?.readText().then((pasted) => {
          if (!caret || !pasted) return;
          const index = latest.current.findIndex((element) => element.id === caret.id);
          const element = latest.current[index];
          if (!element) return;
          if (pasteLines(element, index, caret.at, caret.at, pasted)) return;
          const text = element.text.slice(0, caret.at) + pasted + element.text.slice(caret.at);
          updateElement(element.id, { text });
          setSelection({ id: element.id, start: caret.at + pasted.length, end: caret.at + pasted.length });
        });
        return;
      }
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        removeSpan(one);
        return;
      }
      if (event.key === 'Escape' || event.key.startsWith('Arrow')) {
        setSpan(null);
        return;
      }
      if (!chord && !event.altKey && event.key.length === 1) {
        // Typing over a span replaces it, as in any word processor.
        event.preventDefault();
        const caret = removeSpan(one);
        if (!caret) return;
        const element = latest.current.find((line) => line.id === caret.id);
        if (!element) return;
        updateElement(element.id, { text: element.text.slice(0, caret.at) + event.key + element.text.slice(caret.at) });
        setSelection({ id: element.id, start: caret.at + 1, end: caret.at + 1 });
      }
    };
    window.addEventListener('keydown', keys, true);
    return () => window.removeEventListener('keydown', keys, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [span]);

  /** A press in a line: the start of a drag that may cross lines, or Shift+click to extend to it. */
  const pressLine = (event: React.PointerEvent<HTMLTextAreaElement>, element: ManuscriptElement) => {
    if (event.button !== 0) return;
    const box = event.currentTarget;
    const at = offsetAtPoint(box, event.clientX, event.clientY) ?? box.selectionStart;
    if (event.shiftKey) {
      const from = spanRef.current?.anchor ?? (atLine && atLine !== element.id ? { id: atLine, at: inputs.current.get(atLine)?.selectionStart ?? 0 } : null);
      if (from && from.id !== element.id) {
        event.preventDefault();
        setSpan({ anchor: from, focus: { id: element.id, at } });
        return;
      }
    }
    setSpan(null);
    dragFrom.current = { id: element.id, at, fresh: true };
  };

  /** The last AutoCorrect, so Backspace straight after can take it back. */
  const corrected = useRef<{ id: ManuscriptElementId; text: string; caret: number; from: number; to: number; was: string } | null>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>, element: ManuscriptElement, index: number) => {
    const input = event.currentTarget;
    const empty = element.text.trim().length === 0;
    const chord = event.metaKey || event.ctrlKey;

    // Ctrl/Cmd+Alt+D prints this speech beside the one above it.
    if (chord && event.altKey && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      toggleDual(index);
      return;
    }

    // Ctrl/Cmd+Shift+C cites a source here (addendum 43).
    if (chord && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'c' && cites && !readOnly) {
      event.preventDefault();
      setCiting({ elementId: element.id, at: input.selectionEnd });
      return;
    }

    // Ctrl/Cmd+B, I, U put emphasis on the selection.
    if (chord && !event.altKey && MARK_KEYS[event.key.toLowerCase()]) {
      event.preventDefault();
      const mark = MARK_KEYS[event.key.toLowerCase()] as InlineMark;
      const edit = toggleInline(element.text, input.selectionStart, input.selectionEnd, mark);
      updateElement(element.id, { text: edit.text });
      setSelection({ id: element.id, start: edit.selectionStart, end: edit.selectionEnd });
      return;
    }

    // Ctrl/Cmd+A on a line already wholly selected takes every line (Ken, 21 November).
    if (chord && !event.altKey && event.key.toLowerCase() === 'a' && input.selectionStart === 0 && input.selectionEnd === input.value.length && elements.length > 1) {
      event.preventDefault();
      const firstLine = elements[0]!;
      const lastLine = elements[elements.length - 1]!;
      setSpan({ anchor: { id: firstLine.id, at: 0 }, focus: { id: lastLine.id, at: lastLine.text.length } });
      return;
    }

    // Ctrl/Cmd+1…9 sets the paragraph style outright.
    if (chord && !event.altKey && shortcuts[event.key]) {
      event.preventDefault();
      becomes(element, shortcuts[event.key] as ManuscriptElementType);
      return;
    }

    if (readOnly) return;

    // Backspace straight after an AutoCorrect takes it back, as Word's does.
    const fix = corrected.current;
    corrected.current = null;
    if (
      event.key === 'Backspace' &&
      fix &&
      fix.id === element.id &&
      input.selectionStart === fix.caret &&
      input.selectionEnd === fix.caret &&
      element.text === fix.text
    ) {
      event.preventDefault();
      const back = element.text.slice(0, fix.from) + fix.was + element.text.slice(fix.to);
      const caret = fix.caret - (fix.to - fix.from) + fix.was.length;
      updateElement(element.id, { text: back });
      setSelection({ id: element.id, start: caret, end: caret });
      return;
    }

    // A character's name, offered as it is typed (from Ken: *character names
    // autocomplete like Final Draft*). Tab takes the name, and the Tab after it
    // asks which voice, as before; Return takes it and goes on to the speech.
    if (element.type === 'character' && !chord && !event.altKey) {
      const here = cueAt?.id === element.id ? cueAt : null;
      const offers = here?.shut ? [] : cueMatches(cues, element.text);
      const picked = offers[Math.min(here?.pick ?? 0, offers.length - 1)] ?? null;
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && offers.length > 0) {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setCueAt({ id: element.id, pick: ((here?.pick ?? 0) + step + offers.length) % offers.length, shut: false });
        return;
      }
      if (event.key === 'Escape' && offers.length > 0) {
        event.preventDefault();
        setCueAt({ id: element.id, pick: 0, shut: true });
        return;
      }
      if (event.key === 'Tab' && !event.shiftKey && picked) {
        event.preventDefault();
        updateElement(element.id, { text: picked });
        setSelection({ id: element.id, start: picked.length, end: picked.length });
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey && picked) {
        event.preventDefault();
        // The name and the speech line under it in one change, so neither
        // undoes the other.
        const speech = { ...makeElement(onEnter(format, 'character', false).type) };
        const next = latest.current.map((one) => (one.id === element.id ? { ...one, text: picked } : one));
        next.splice(index + 1, 0, speech);
        setElements(next);
        setCueAt(null);
        setFocusId(speech.id);
        return;
      }
    }

    // A scene heading typed in its parts: the offers under it, and Tab from
    // INT./EXT. to the place to the time of day (addendum 51).
    if (element.type === 'scene_heading' && !chord && !event.altKey && element.text.length > 0) {
      const caret = input.selectionStart;
      const slot = headingSlotAt(element.text, caret);
      const here = slugAt?.id === element.id ? slugAt : null;
      const offers = here?.shut ? [] : slugOffers(element, caret);
      const picked = offers[Math.min(here?.pick ?? 0, offers.length - 1)] ?? null;
      const put = (edit: { text: string; caret: number } | null) => {
        if (!edit) return false;
        updateElement(element.id, { text: edit.text });
        setSelection({ id: element.id, start: edit.caret, end: edit.caret });
        setSlugAt({ id: element.id, caret: edit.caret, pick: 0, shut: false });
        return true;
      };
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && offers.length > 0) {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setSlugAt({ id: element.id, caret, pick: ((here?.pick ?? 0) + step + offers.length) % offers.length, shut: false });
        return;
      }
      if (event.key === 'Escape' && offers.length > 0) {
        event.preventDefault();
        setSlugAt({ id: element.id, caret, pick: 0, shut: true });
        return;
      }
      if (event.key === 'Enter' && !event.shiftKey && picked && slot.typed.trim().length > 0) {
        event.preventDefault();
        put(acceptHeadingSuggestion(element.text, slot, picked));
        return;
      }
      if (event.key === 'Tab' && event.shiftKey) {
        if (put(retreatHeading(element.text, slot))) {
          event.preventDefault();
          return;
        }
      } else if (event.key === 'Tab') {
        // Tab takes what is picked (when something has been typed to pick it)
        // and moves on: a setting lands with the caret at the place; a place
        // goes on to the time.
        let text = element.text;
        let edit: { text: string; caret: number } | null = null;
        if (picked && slot.typed.trim().length > 0) {
          edit = acceptHeadingSuggestion(text, slot, picked);
          text = edit.text;
        }
        if (!edit || slot.part === 'place') {
          const onward = advanceHeading(text, headingSlotAt(text, edit ? edit.caret : caret));
          edit = onward ?? edit;
        }
        if (put(edit)) {
          event.preventDefault();
          return;
        }
      }
    }

    // Return continues what you are doing.
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      /**
       * **Return in the middle of a line cuts it in two** (from Ken, 21
       * November: *take a piece that was already written in one paragraph…
       * and just hit enter to create a new paragraph like you would in a word
       * processor*). The words after the caret (less any selection) become a
       * new line of the same style, the caret at its start; Return at the
       * very start opens an empty line above. Only at the end of a line does
       * Return go on to the next style, as Final Draft's does.
       */
      const start = input.selectionStart;
      const end = input.selectionEnd;
      if (!empty && (start < element.text.length || end < element.text.length)) {
        splitAt(element, index, start, end);
        return;
      }
      applyTyping(onEnter(format, element.type, empty), element, index);
      return;
    }

    // Tab reaches for the next mode rather than moving focus.
    if (event.key === 'Tab') {
      event.preventDefault();
      const typing = onTab(format, element.type, {
        empty,
        extensionOffered: offered.current.has(element.id as string) || hasExtension(element.text),
        direction: event.shiftKey ? -1 : 1,
      });
      if (typing.extensions) {
        offered.current.add(element.id as string);
        setExtensionsFor(element.id);
        return;
      }
      setExtensionsFor(null);
      applyTyping(typing, element, index);
      return;
    }

    // Backspace at the very start of an empty element removes it.
    if (event.key === 'Backspace' && input.selectionStart === 0 && input.selectionEnd === 0) {
      if (element.text.length === 0 && elements.length > 1) {
        event.preventDefault();
        removeAt(index);
      }
      return;
    }

    if (event.key === 'ArrowUp' && input.selectionStart === 0) {
      const previous = elements[index - 1];
      if (previous) {
        event.preventDefault();
        setFocusId(previous.id);
      }
      return;
    }

    if (event.key === 'ArrowDown' && input.selectionStart === input.value.length) {
      const next = elements[index + 1];
      if (next) {
        event.preventDefault();
        setFocusId(next.id);
      }
    }
  };

  const row = (element: ManuscriptElement, index: number, dual: boolean) => {
    // A figure is an element of the manuscript (addendum 16 §3), so it sits in
    // the reading order like everything else — but it is a picture rather than
    // a line, and drawing it through the ordinary row gave a bare caption
    // floating where the diagram should be.
    if (element.type === 'figure') {
      const page = breaks?.get(element.id);
      return (
        <Fragment key={element.id}>
          {page ? (
            <div className="page-break" aria-label={`Page ${page} starts here`}>
              <span>{page}.</span>
            </div>
          ) : null}
          <FigureRow
            file={file}
            element={element}
            readOnly={readOnly}
            onCaption={(text) => updateElement(element.id, { text })}
            onRemove={() => onUpdate((current) => removeFigure(current, beat.id, element.id))}
          />
        </Fragment>
      );
    }

    const geometry = dual && layout.dual ? layout.dual : layout;
    const indent = geometry.indent[element.type] ?? 0;
    // A prose paragraph's five spaces belong to its opening line only (§6.4).
    const firstIndent = dual ? 0 : layout.firstIndent?.[element.type] ?? 0;
    const width = dual && layout.dual ? layout.dual.width - indent : layout.width[element.type] ?? layout.columns;
    const page = breaks?.get(element.id);
    const importedFace = typeof element.attributes.face === 'string' ? element.attributes.face : '';
    const importedSize = typeof element.attributes.size === 'number' && element.attributes.size > 0 ? element.attributes.size : 0;
    /**
     * How this line is set, read the one way the toolbar and the book read it.
     *
     * The **size** is drawn here only where the writer chose it, which is the
     * printer's own rule (addendum 02 §19a): an import's size is the
     * document's and shows under the Script's *As imported* face, so drawing
     * it here would make this screen disagree with the page. The alignment
     * and the ink have no such gate, the book honouring both outright.
     */
    const line = lineTypeOf(element);
    const own = { ...line, size: setByWriter(element) ? line.size : null };
    // Inner-life notes and planned Must show items: beside the line, never one.
    const aside = asides?.(element.id as string) ?? null;
    return (
      <Fragment key={element.id}>
        {aside?.before ?? null}
        {page ? (
          <div className="page-break" aria-label={`Page ${page} starts here`}>
            <span>{page}.</span>
          </div>
        ) : null}
        <div
          data-element-id={element.id as string}
          onDragOver={
            movable
              ? (event) => {
                  if (!carryingLines.current) return;
                  event.preventDefault();
                  const box = event.currentTarget.getBoundingClientRect();
                  const before = event.clientY < box.top + box.height / 2;
                  setDropAt((current) => (current?.id === element.id && current.before === before ? current : { id: element.id as string, before }));
                }
              : undefined
          }
          onDrop={
            movable
              ? (event) => {
                  event.preventDefault();
                  const ids = carryingLines.current;
                  carryingLines.current = null;
                  const box = event.currentTarget.getBoundingClientRect();
                  setDropAt(null);
                  if (ids) moveLines(ids, element.id as string, event.clientY < box.top + box.height / 2);
                }
              : undefined
          }
          className={[
            placedBlock.includes(element.id as string) ? 'placed-block' : '',
            taskPassage?.ranges.some((range) => range.elementId === (element.id as string)) ? 'task-passage-line' : '',
            dropAt?.id === element.id ? (dropAt.before ? 'line-drop-before' : 'line-drop-after') : '',
            `element element-${element.type}`,
            // **Centred where the page centres it** (addendum 40): a stage
            // play's cue and heading, or anything the writer centred in
            // Customise. Not in a dual column, which has no centre of its own.
            !dual && layout.centred?.has(element.type) ? 'centred' : '',
            // How the document it came from set it (addendum 21 §3), honoured
            // only under the Script's *As imported* face.
            importedFace ? 'imported-face' : '',
            importedSize ? 'imported-size' : '',
            /**
             * **What is set here is drawn here** (addendum 02 §19a). The
             * element has carried a size and an alignment since the Word
             * importer was built and the writing screen drew neither: the
             * variables were set on this very row and the only rules that
             * read them were the Script's, under *As imported*. So a writer
             * setting a paragraph on the one screen built for writing saw
             * nothing happen, which reads exactly like the control not
             * working.
             */
            own.size !== null ? 'own-size' : '',
            own.align !== null ? 'own-align' : '',
            own.colour !== null ? 'inked' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          // The page geometry as variables, so a narrow column can trade the
          // fixed width for the room it has without losing the indent.
          style={
            {
              '--indent': `${indent}ch`,
              '--width': `${width}ch`,
              '--first-indent': `${firstIndent}ch`,
              ...(importedFace ? { '--imported-face': `'${importedFace.replace(/'/g, '')}', serif` } : {}),
              ...(importedSize ? { '--imported-size': `${importedSize}pt` } : {}),
              ...(own.size !== null ? { '--own-size': `${own.size}pt` } : {}),
              ...(own.align !== null ? { '--own-align': own.align } : {}),
              ...(own.colour !== null ? { '--line-ink': own.colour } : {}),
            } as React.CSSProperties
          }
        >
          {/* **In the margin, never in the way**: it is outside the measure,
              carries no tab stop of its own and does nothing on a press —
              reading is the whole of it, and what it says is in the title so
              there is no second panel to open. */}
          {(marks.get(element.id) ?? []).length > 0 ? (
            <span
              className="element-marks"
              title={describePassageMarks(marks.get(element.id) ?? [])}
              aria-label={describePassageMarks(marks.get(element.id) ?? [])}
            >
              {(marks.get(element.id) ?? []).map((mark, at) => (
                <i key={at} className={`element-mark mark-${mark.kind}`} />
              ))}
            </span>
          ) : null}
          {movable && !readOnly ? (
            <span
              className="element-grip"
              draggable
              title={placedBlock.includes(element.id as string) ? t('Drag the placed text to where it belongs') : t('Drag this line somewhere else')}
              aria-hidden="true"
              onDragStart={(event) => {
                event.dataTransfer.setData('text/plain', element.text);
                event.dataTransfer.effectAllowed = 'move';
                carryingLines.current = placedBlock.includes(element.id as string) ? [...placedBlock] : [element.id as string];
              }}
              onDragEnd={() => {
                carryingLines.current = null;
                setDropAt(null);
              }}
            >
              ⠿
            </span>
          ) : null}
          <select
            className="element-type"
            value={element.type}
            aria-label={t('Element type')}
            disabled={readOnly}
            onChange={(event) => updateElement(element.id, { type: event.target.value as ManuscriptElementType })}
          >
            {elementTypes.map((type) => (
              <option key={type} value={type}>
                {type.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          {element.type === 'character' && layout.dual && !readOnly ? (
            <button
              type="button"
              className={isDual(element) ? 'dual-toggle on' : 'dual-toggle'}
              aria-pressed={isDual(element)}
              aria-label={t('Print beside the speech above')}
              title={t('Print beside the speech above (Ctrl/Cmd+Alt+D)')}
              onClick={() => toggleDual(index)}
            >
              ⇹
            </button>
          ) : null}
          <div className="field">
            {/* The same characters as the box above it, styled: what is typed
                is what will print, marks and all, in place. */}
            {/* What the Adaptation page has sent from this paragraph, marked in its label's colour. */}
            {highlights ? <HighlightLayer text={element.text} marks={highlights(element.id as string)} /> : null}
            <div className="ink" aria-hidden="true">
              <Marked text={element.text} markers={markers} />
            </div>
            <textarea
              ref={(node) => {
                if (node) inputs.current.set(element.id, node);
                else inputs.current.delete(element.id);
              }}
              rows={1}
              placeholder={element.type.replace(/_/g, ' ')}
              value={element.text}
              {...(element.type === 'character'
                ? { list: `cues-${beat.id}` }
                : {})}
              // Where the caret is in a heading, for the offers under it.
              onSelect={(event) => {
                if (element.type === 'character') {
                  setCueAt((was) => (was?.id === element.id ? was : { id: element.id, pick: 0, shut: false }));
                  return;
                }
                if (element.type !== 'scene_heading') return;
                const caret = event.currentTarget.selectionStart;
                setSlugAt((was) => (was?.id === element.id && was.caret === caret ? was : { id: element.id, caret, pick: was?.id === element.id ? was.pick : 0, shut: was?.id === element.id ? was.shut : false }));
              }}
              readOnly={readOnly}
              onPointerDown={(event) => pressLine(event, element)}
              onFocus={() => {
                setAtLine(element.id);
                onActivate?.();
              }}
              // A name typed as a cue is a character. Noted when the writer
              // leaves the line rather than on every keystroke, so R, RU, RUV
              // do not become three people (addendum 02 §16).
              onBlur={() => {
                if (element.type === 'scene_heading') setSlugAt(null);
                if (element.type === 'character') setCueAt(null);
                // A parenthetical left half-open closes itself. Done on the way
                // out rather than on every keystroke, so deleting the bracket
                // to retype the line is not fought character by character.
                if (element.type === 'parenthetical') {
                  const closed = retype(element.text, 'parenthetical', 'parenthetical').text;
                  if (closed !== element.text) updateElement(element.id, { text: closed });
                  return;
                }
                if (element.type !== 'character' || element.text.trim().length === 0) return;
                onUpdate((current) => notedCast(current));
              }}
              onChange={(event) => {
                const box = event.target;
                /**
                 * **AutoCorrect** (from Ken, 21 November: *correct common
                 * words without asking — but this feature can be turned
                 * off*): a slip put right as its word is finished. Typing
                 * only, never a paste or dictation; Backspace straight after
                 * takes it back. Off in Preferences.
                 */
                const typed = (event.nativeEvent as InputEvent).inputType === 'insertText';
                const fixed = typed && box.selectionStart === box.selectionEnd && readPreference('autocorrect', true) ? autocorrectAt(box.value, box.selectionStart) : null;
                if (fixed) {
                  corrected.current = { id: element.id, ...fixed };
                  writeText(element, fixed.text);
                  setSelection({ id: element.id, start: fixed.caret, end: fixed.caret });
                  return;
                }
                writeText(element, box.value);
                if (element.type === 'character') setCueAt({ id: element.id, pick: 0, shut: false });
              }}
              // A click on a citation's marker opens it (spec §4: *click
              // marker … Edit Source or Change Source*). The marker is drawn
              // under the box, so the click lands in the box, inside the token.
              onClick={(event) => {
                if (!cites) return;
                const input = event.currentTarget;
                if (input.selectionStart !== input.selectionEnd) return;
                const token = citationAtCaret(element, input.selectionStart);
                if (token) setCiting({ elementId: element.id, at: token.end, key: token.key, start: token.start, end: token.end });
              }}
              onPaste={(event) => handlePaste(event, element, index)}
              onKeyDown={(event) => handleKeyDown(event, element, index)}
              // Story → plan (addendum 08 §7): right-click the writing and it
              // becomes characterization, without leaving the page. The
              // selection is read here because opening the menu loses it.
              onContextMenu={(event) => {
                if (readOnly) return;
                const input = event.currentTarget;
                const picked = input.value.slice(input.selectionStart, input.selectionEnd).trim();
                const text = picked.length > 0 ? picked : element.text.trim();
                // An empty line still opens the menu: the splits are about
                // where the line stands, not what is on it.
                event.preventDefault();
                setCaught({
                  x: event.clientX,
                  y: event.clientY,
                  elementId: element.id,
                  text,
                  at: input.selectionEnd,
                  value: input.value,
                  from: input.selectionStart,
                  to: input.selectionEnd,
                  // The word under the pointer: a right-click does not move
                  // the caret on every platform (on Windows it stays put).
                  point: offsetAtPoint(input, event.clientX, event.clientY),
                  box: input,
                  span: spanRef.current,
                });
              }}
            />
          </div>

          {/* **A block quote asks for its source** (from Ken, 21 November:
              *the block quote at the end needs to ask you for the reference
              or citation. And if you don't have it yet, it'll say need
              citation… click that and it'll list all the citations that you
              have… usually author and date, if not a page number*). Under
              the quote: the library as a drop-down, how it reads, and the page. */}
          {cites && !readOnly && element.type === 'blockquote' ? quoteSource(element) : null}

          {/* The heading's offers, under the line while the caret is in it. */}
          {slugAt?.id === element.id && !slugAt.shut && !readOnly ? (
            <LineOffers
              offers={slugOffers(element, slugAt.caret)}
              title={HEADING_PART_TITLES[headingSlotAt(element.text, slugAt.caret).part]}
              pick={slugAt.pick}
              onPick={(choice) => {
                const slot = headingSlotAt(element.text, slugAt.caret);
                const edit = acceptHeadingSuggestion(element.text, slot, choice);
                updateElement(element.id, { text: edit.text });
                setSelection({ id: element.id, start: edit.caret, end: edit.caret });
                setSlugAt({ id: element.id, caret: edit.caret, pick: 0, shut: false });
                setFocusId(element.id);
              }}
            />
          ) : null}

          {/* The names that start with what has been typed in a cue. */}
          {cueAt?.id === element.id && !cueAt.shut && !readOnly && element.type === 'character' && extensionsFor !== element.id ? (
            <LineOffers
              offers={cueMatches(cues, element.text)}
              title={t('Character')}
              pick={cueAt.pick}
              onPick={(choice) => {
                updateElement(element.id, { text: choice });
                setSelection({ id: element.id, start: choice.length, end: choice.length });
                setFocusId(element.id);
              }}
            />
          ) : null}

          {/* Which voice is this? Offered beside the name, closed by choosing
              one or by pressing Escape (addendum 02 §19). */}
          {extensionsFor === element.id ? (
            <ExtensionMenu
              onPick={(mark) => {
                updateElement(element.id, { text: withExtension(element.text, mark) });
                setExtensionsFor(null);
                setFocusId(element.id);
              }}
              onClose={() => {
                setExtensionsFor(null);
                setFocusId(element.id);
              }}
            />
          ) : null}
        </div>
        {aside?.after ?? null}
      </Fragment>
    );
  };

  /**
   * The right-click on a line (addendum 02 §6a): what the writing can
   * become, and — first, because it is what a writer reaching for the
   * menu most often wants — where the story can be cut. *Split the scene
   * here* makes this line the first of a new scene, exactly as a
   * screenplay's; *Split the passage here* cuts the beat. Both are greyed
   * with the reason on a line that already opens its scene or its beat.
   */
  /**
   * **Spelling and editing, first in the menu**, as in any word processor
   * (from Ken: *the spell check catches mistakes but there should be a
   * right-click menu like standard in writing software with a suggestion and
   * other standard menu options*). This menu replaces the browser's, so it
   * carries the browser's items itself: the suggestions for a misspelled word
   * and Add to Dictionary (asked of the desktop's spellchecker, absent in the
   * browser preview), then Cut, Copy, Paste and Select All.
   */
  const editingEntries = (at: NonNullable<typeof caught>): MenuEntry[] => {
    if (readOnly || at.value === undefined || at.from === undefined || at.to === undefined) return [];
    const value = at.value;
    const from = at.from;
    const to = at.to;
    const put = (text: string, caret: number) => {
      updateElement(at.elementId, { text });
      setFocusId(at.elementId);
      requestAnimationFrame(() => at.box?.setSelectionRange(caret, caret));
    };
    /**
     * **Cut, Copy and Paste first** (from Ken, 4 December: *cut and copy are
     * not working, and they should be at the top*). A selection across lines
     * is drawn over the ink rather than held by the box under the pointer, so
     * the menu asks for it first and acts on it as Ctrl/Cmd+C, X and V do.
     */
    const across = at.span ?? null;
    const picked = value.slice(from, to);
    const nothing = across || picked.length > 0 ? null : t('Select some words first');
    const entries: MenuEntry[] = [
      {
        label: t('Cut'),
        disabled: nothing,
        onPick: () => {
          if (across) {
            copySpan(across);
            removeSpan(across);
            return;
          }
          void navigator.clipboard?.writeText(picked);
          put(replaceRange(value, from, to, ''), from);
        },
      },
      {
        label: t('Copy'),
        disabled: nothing,
        onPick: () => {
          if (across) {
            copySpan(across);
            return;
          }
          void navigator.clipboard?.writeText(picked);
          setFocusId(at.elementId);
        },
      },
      {
        label: t('Paste'),
        onPick: () => {
          if (across) {
            const caret = removeSpan(across);
            void navigator.clipboard?.readText().then((pasted) => {
              if (!caret || !pasted) return;
              const index = latest.current.findIndex((element) => element.id === caret.id);
              const element = latest.current[index];
              if (!element || pasteLines(element, index, caret.at, caret.at, pasted)) return;
              updateElement(caret.id, { text: replaceRange(element.text, caret.at, caret.at, pasted) });
              setFocusId(caret.id);
            });
            return;
          }
          void navigator.clipboard
            ?.readText()
            .then((pasted) => put(replaceRange(value, from, to, pasted), from + pasted.length))
            .catch(() => setFocusId(at.elementId));
        },
      },
      {
        label: t('Select All'),
        onPick: () => {
          setFocusId(at.elementId);
          requestAnimationFrame(() => at.box?.select());
        },
      },
    ];
    // Spelling and synonyms from the program's own dictionary, the same as
    // every other text field's menu (TextMenu): **for one word only** (from
    // Ken: *synonyms should only show up if you select a single word, not a
    // paragraph*) — the word under the pointer, or a selection that is a
    // single word. A selection of more than that, or across lines, has none.
    const point = at.point ?? null;
    const inside = point !== null && to > from && point >= from && point <= to;
    const oneWord = !across && (to === from || !/\s/.test(picked.trim()));
    const word = !oneWord ? null : point === null || inside ? wordAt(value, from, to) : wordAt(value, point, point);
    if (word) {
      const forWord = wordEntries(word.word, (text) => put(replaceRange(value, word.from, word.to, text), word.from + text.length));
      // A misspelling's suggestions come first, ahead of Cut and Copy.
      if (isMisspelled(word.word)) entries.unshift(...forWord, 'rule');
      else entries.push('rule', ...forWord);
    }
    entries.push('rule');
    return entries;
  };

  const writingMenu = (at: { elementId: ManuscriptElementId; text: string; at?: number }): MenuEntry[] => {
    const nouns = nounsFor(format);
    const place = locateElement(file, at.elementId as string);
    const firstOfUnit = place ? place.beatIndex === 0 && place.index === 0 : true;
    const firstOfBeat = place ? place.index === 0 : true;
    const none = at.text.length === 0 ? t('Nothing on this line yet') : null;
    const entries: MenuEntry[] = [
      {
        label: t('Split the {unit} here', { unit: nouns.unit.toLowerCase() }),
        disabled: firstOfUnit ? t('This line already opens the {unit}', { unit: nouns.unit.toLowerCase() }) : null,
        note: firstOfUnit ? null : t('The words from here become a {unit} of their own.', { unit: nouns.unit.toLowerCase() }),
        onPick: () => onUpdate((current) => splitUnitBefore(current, at.elementId as string).file),
      },
      {
        // Named for what it does, beside the cut above it (§6b, from Ken:
        // *if you're within a beat and you right-click, you can split a beat
        // at that point, where the cursor is at*). It read *New beat from
        // here*, which is the same act described from the other end and did
        // not read as the pair it is.
        label: t('Split the {sub} here', { sub: nouns.sub.toLowerCase() }),
        disabled: firstOfBeat ? t('This line already opens the {sub}', { sub: nouns.sub.toLowerCase() }) : null,
        note: firstOfBeat ? null : t('The words from here become a {sub} of their own.', { sub: nouns.sub.toLowerCase() }),
        onPick: () => onUpdate((current) => splitBeatBefore(current, at.elementId as string).file),
      },
      'rule',
      {
        label: t('Make this a character moment…'),
        // What the act does, said under the label rather than in a hover
        // nobody sees (addendum 02 §6b's note).
        note: t('Files the passage under somebody, and marks it used here.'),
        disabled: none,
        onPick: () => setFiling({ elementId: at.elementId, text: at.text }),
      },
    ];
    // An index is a book's, so a screenplay is never offered one (addendum
    // 10 §2): a stack of scripts each numbering from its own page one has no
    // single page 34 for an entry to point at.
    // **The three that collect while you read** (§17b, from Ken). The index's
    // has been here since addendum 10 §6 and is the better half of the three,
    // its page number being read off the pagination; the other two are built
    // to its shape. All three are a book's, so a screenplay is offered none.
    if (cites) {
      entries.push({
        label: t('Insert citation…'),
        note: 'a source from the References library, its marker here',
        onPick: () => setCiting({ elementId: at.elementId, at: at.at ?? (latest.current.find((one) => one.id === at.elementId)?.text.length ?? 0) }),
      });
    }
    if (hasBookIndex(file.project.format)) {
      entries.push(
        { label: t('Add to the index…'), disabled: none, onPick: () => setIndexing({ elementId: at.elementId, text: at.text }) },
        { label: t('Add to the glossary…'), disabled: none, note: t('the words you picked, as a term to define'), onPick: () => setCollecting({ kind: 'glossary', text: at.text }) },
        // The passage rather than the word: an appendix holds material, and
        // the note says so before the press rather than after it.
        { label: t('Add to the appendix…'), disabled: none, note: t('this passage, copied — the writing stays'), onPick: () => setCollecting({ kind: 'appendix', text: at.text }) },
      );
    }
    entries.push(
      { label: t('Make this a setup or a payoff…'), disabled: none, onPick: () => setPlanting({ text: at.text }) },
      { label: t('Tag a theme or a motif…'), disabled: none, onPick: () => setTagging({ elementId: at.elementId, text: at.text }) },
      { label: t('Add to Research ▸ Links…'), disabled: none, onPick: () => setThreading({ elementId: at.elementId, text: at.text }) },
    );
    // A picture belongs to any book with pictures in it — a children's book
    // as much as a textbook (addendum 20 §8a). Absent rather than greyed on
    // a script, and absent on a book whose library is empty: *put a picture
    // here* with nothing to put is not an offer.
    if (isProseFormat(file.project.format) && graphicsInOrder(file).length > 0) {
      entries.push({ label: isInstructional(file.project.format) ? t('Put a figure here…') : t('Put a picture here…'), onPick: () => setPlacing({ elementId: at.elementId }) });
    }
    return entries;
  };

  /** How the line the cursor is in is set, for the toolbar to read back. */
  const lineAt = (() => {
    const element = atLine ? elements.find((one) => one.id === atLine) : undefined;
    return element ? lineTypeOf(element) : null;
  })();

  return (
    <div
      ref={pageRef}
      className={readOnly ? 'page-column reading' : 'page-column'}
      style={{ width: `${layout.columns}ch`, position: 'relative' }}
    >
      {/* The markup notes' circles, over the words they belong to. */}
      {badges.map((badge) => (
        <span
          key={badge.number}
          className="mark-num page-mark-num"
          aria-hidden="true"
          style={{ top: badge.top, left: badge.left }}
          data-mark-number={badge.number}
        >
          {badge.number}
        </span>
      ))}
      {/* The cue list is the beat's own: it is ordered for this beat. */}
      <datalist id={`cues-${beat.id}`}>
        {cues.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {items.map((item) => {
        // A page's worth of the beat, when the page view has divided it. Two
        // speeches printed side by side stay together, on the page their
        // first line falls on.
        const first = item.kind === 'element' ? item.index : (item.indexes[0] as number);
        if (only && !only.has(first)) return null;

        if (item.kind === 'element') return row(item.element, item.index, false);
        // Two speeches at once: side by side here, as they will be on the page.
        const split = item.indexes.slice(0, item.left.length);
        const rest = item.indexes.slice(item.left.length);
        return (
          <div className="dual-row" key={`dual-${item.left[0]?.id ?? rest[0]}`} style={dualStyle(layout)}>
            <div className="dual-column">{item.left.map((element, position) => row(element, split[position] as number, true))}</div>
            <div className="dual-column">{item.right.map((element, position) => row(element, rest[position] as number, true))}</div>
          </div>
        );
      })}

      {/* **How the writing is set** (addendum 02 §19a, from Ken: *put a toolbar
          on the top of the beats screen*).

          It goes through the same slot the Dictate button does, for §8c's own
          reason: the paper holds nothing but somebody's words, and a tool of
          the writing screen stands in the writing screen's chrome. Given no
          slot it draws in place, which is what every surface but the writing
          screen gets. */}
      {toolbar && !readOnly
        ? (() => {
            const control = (
              <WritingToolbar
                type={maySetType(format)}
                line={lineAt}
                noun={nounsFor(format).sub}
                onMark={markLine}
                onType={typeLine}
                {...(cites && !readOnly ? { onCite: citeHere } : {})}
              />
            );
            return dictationSlot ? createPortal(control, dictationSlot) : control;
          })()
        : null}

      {elements.length === 0 && emptyLabel && !readOnly ? (
        <button
          type="button"
          className="ghost add-element"
          onClick={() => {
            onActivate?.();
            insertAfter(-1, defaultElementType(format));
          }}
        >
          {emptyLabel}
        </button>
      ) : null}

      {/* Dictation (spec §9). The button is offered until a session proves
          there is no speech service behind it, after which the system's own
          dictation is named instead — see `dictation.ts` for why this is
          settled by trying rather than by guessing the platform. */}
      {/* **A button in the corner, and the instructions in its tooltip**, from
          Ken: *it would be too distracting for a writer*. He is right, and the
          reason is worth keeping — the line naming the five spoken styles was
          standing prose under somebody's manuscript, a permanent reminder of
          how to use a tool they may never press. What a writer needs on the
          page is a way in and a light that says whether it is listening;
          everything else is something you go and look for, once. */}
      {dictation && !readOnly
        ? (() => {
            const control = (
              <div className="dictation">
          {/* **Absent rather than greyed** where the app cannot hear for
              itself: a disabled Dictate is a control that can only refuse. One
              short line stands in its place, in the same corner, with the rest
              of what to do in its own tooltip. */}
          {kind === 'offer' ? (
            <button
              type="button"
              className={dictating ? 'dictate-toggle on' : 'dictate-toggle'}
              aria-pressed={dictating}
              title={dictationHelp(kind)}
              onClick={toggleDictation}
            >
              <MicrophoneGlyph listening={dictating} />
              <span>{dictating ? t('Listening') : t('Dictate')}</span>
            </button>
          ) : (
            <span className="muted small dictate-instead" title={dictationHelp(kind)}>
              {tr('To dictate, put the cursor in a line and {systemDictationKey}.', { systemDictationKey: systemDictationKey() })}
            </span>
          )}

          {/* What was heard, and anything that went wrong, still say so — a
              recogniser running silently is the one state that needs words. */}
                {heard.length > 0 ? <span className="dictation-heard">{heard}</span> : null}
                {voiceNote ? <span className="error small">{voiceNote}</span> : null}
              </div>
            );
            // The slot when the surface gave one, in place when it did not.
            return dictationSlot ? createPortal(control, dictationSlot) : control;
          })()
        : null}

      {caught ? (
        <ContextMenu
          x={caught.x}
          y={caught.y}
          label={t('What to do with this writing')}
          entries={[...editingEntries(caught), ...writingMenu(caught), ...(menuExtra && menuExtra.length > 0 ? (['rule', ...menuExtra] as MenuEntry[]) : [])]}
          onClose={() => setCaught(null)}
        />
      ) : null}

      {filing ? (
        <FileAsCharacterization
          file={file}
          beat={beat}
          elementId={filing.elementId}
          passage={filing.text}
          onUpdate={onUpdate}
          onClose={() => setFiling(null)}
        />
      ) : null}

      {citing ? (
        <CitationDialog
          file={file}
          onUpdate={onUpdate}
          citation={citing.key ? citationByKey(file, citing.key) : null}
          missingKey={citing.key && !citationByKey(file, citing.key) ? citing.key : null}
          onDone={placeCitation}
          {...(citing.key ? { onRemove: removeCitation } : {})}
          onClose={() => setCiting(null)}
        />
      ) : null}
      {indexing ? (
        <FileInIndex
          file={file}
          beatId={beat.id}
          elementId={indexing.elementId}
          passage={indexing.text}
          onUpdate={onUpdate}
          onClose={() => setIndexing(null)}
        />
      ) : null}

      {collecting ? (
        <CollectIntoBackMatter
          file={file}
          kind={collecting.kind}
          passage={collecting.text}
          onUpdate={onUpdate}
          onClose={() => setCollecting(null)}
        />
      ) : null}

      {planting ? (
        <PlantSetupOrPayoff
          file={file}
          beatId={beat.id}
          passage={planting.text}
          onUpdate={onUpdate}
          onClose={() => setPlanting(null)}
        />
      ) : null}

      {tagging ? (
        <TagThematic
          file={file}
          beatId={beat.id}
          elementId={tagging.elementId}
          passage={tagging.text}
          onUpdate={onUpdate}
          onClose={() => setTagging(null)}
        />
      ) : null}

      {threading ? (
        <AddToThread
          file={file}
          beatId={beat.id}
          elementId={threading.elementId}
          passage={threading.text}
          onUpdate={onUpdate}
          onClose={() => setThreading(null)}
        />
      ) : null}

      {placing ? (
        <PutAFigureHere
          file={file}
          beatId={beat.id}
          afterElementId={placing.elementId}
          onUpdate={onUpdate}
          onClose={() => setPlacing(null)}
        />
      ) : null}
    </div>
  );
}

const dualStyle = (layout: PageLayoutSpec): React.CSSProperties =>
  layout.dual
    ? ({ '--dual-width': `${layout.dual.width}ch`, '--dual-gap': `${layout.dual.gap}ch` } as React.CSSProperties)
    : {};

/**
 * The line's own characters, marks included, wearing their emphasis. The
 * capitals a cue or a slugline is printed in come from the stylesheet, which
 * dresses this and the box above it alike, so the two never drift apart.
 */
function Marked({ text, markers = null }: { text: string; markers?: ReadonlyMap<string, string> | null }) {
  const spans = useMemo(() => parseInlineMarks(text), [text]);
  return (
    <>
      {spans.map((span, position) => (
        <Emphasis key={position} span={span} markers={markers} />
      ))}
      {/* A zero-width space keeps an empty line the height of a full one. */}
      {'​'}
    </>
  );
}

function Emphasis({ span, markers = null }: { span: InlineSpan; markers?: ReadonlyMap<string, string> | null }) {
  // A citation token keeps its characters' room, so the box above lines up,
  // and wears its marker as a chip (addendum 43). One with no record says so.
  if (span.citation && markers) {
    const marker = markers.get(span.citation);
    return (
      <span className={marker ? 'cite-chip' : 'cite-chip missing'} data-marker={marker || '?'}>
        {span.text}
      </span>
    );
  }
  let node: React.ReactNode = span.marker ? <span className="mark">{span.text}</span> : span.text;
  if (span.underline) node = <u>{node}</u>;
  if (span.italic) node = <i>{node}</i>;
  if (span.bold) node = <b>{node}</b>;
  return <>{node}</>;
}

/**
 * The offers under a line: a scene heading's, for the part the caret is in, or
 * the names for a cue. Chosen with the arrows and Tab or Return from the line
 * itself; a click takes one too, without moving the caret out of the line.
 */
const HEADING_PART_TITLES: Record<HeadingPart, string> = {
  setting: N_('Interior or exterior'),
  place: N_('Place'),
  time: N_('Time of day'),
};

function LineOffers({ offers, title: name, pick, onPick }: { offers: string[]; title: string; pick: number; onPick(choice: string): void }) {
  if (offers.length === 0) return null;
  const chosen = Math.min(pick, offers.length - 1);
  const title = t(name);
  return (
    <div className="heading-offers" role="listbox" aria-label={title}>
      <h5>{title}</h5>
      {offers.map((one, position) => (
        <div
          key={one}
          role="option"
          aria-selected={position === chosen}
          className={position === chosen ? 'heading-offer on' : 'heading-offer'}
          onMouseDown={(event) => {
            event.preventDefault();
            onPick(one);
          }}
        >
          {one}
        </div>
      ))}
    </div>
  );
}

/**
 * The extensions a cue can carry, grouped the way they are used and each
 * saying what it means — "(P.A.)" on its own tells nobody anything.
 */
function ExtensionMenu({ onPick, onClose }: { onPick(mark: string): void; onClose(): void }) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panel.current?.querySelector('button')?.focus();
  }, []);

  return (
    <div
      ref={panel}
      className="extension-menu"
      role="menu"
      aria-label={t('Extension')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {EXTENSION_GROUPS.map((group) => {
        const marks = EXTENSIONS.filter((extension) => extension.group === group.id);
        if (marks.length === 0) return null;
        return (
          <Fragment key={group.id}>
            <h5>{group.label}</h5>
            {marks.map((extension) => (
              <button
                key={extension.mark}
                type="button"
                role="menuitem"
                className="extension-item"
                onClick={() => onPick(extension.mark)}
              >
                <span className="extension-mark">{extension.mark}</span>
                <span className="extension-term">{extension.term}</span>
                <span className="extension-what muted">{extension.what}</span>
              </button>
            ))}
          </Fragment>
        );
      })}
      <button type="button" role="menuitem" className="extension-item ghost" onClick={() => onPick('')}>
        <span className="extension-mark">—</span>
        <span className="extension-term">{t('No extension')}</span>
      </button>
    </div>
  );
}

/**
 * A figure, where the author put it (addendum 16 §3, §9).
 *
 * **The number is not stored and there is nowhere to type one**: it is counted
 * in reading order, so dragging this section to the front of the book renumbers
 * every figure with nothing run. The same rule the chapter page's number
 * follows, pointed at pictures.
 *
 * The caption here is the *placement's* — it starts as the picture's and then
 * goes its own way, which is what lets one diagram be captioned twice in one
 * book. Removing is `removeFigure`, which takes the figure out of the writing
 * and leaves the picture in the library: §12's two different acts.
 *
 * A picture that has been deleted from the library leaves its figure standing
 * and reading as missing, rather than silently taking the writer's caption and
 * whatever the words around it promised.
 */
function FigureRow({
  file,
  element,
  readOnly,
  onCaption,
  onRemove,
}: {
  file: ProjectFile;
  element: ManuscriptElement;
  readOnly: boolean;
  onCaption(text: string): void;
  onRemove(): void;
}) {
  const assetId = (element.attributes.assetId ?? '') as string;
  const asset = (file.assets ?? []).find((one) => (one.id as string) === assetId) ?? null;
  const number = useMemo(
    () => figuresInOrder(file).find((one) => (one.elementId as string) === (element.id as string))?.number ?? null,
    [file, element.id],
  );

  return (
    <figure className={asset ? 'figure-element' : 'figure-element missing'}>
      {asset ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={asset.data} alt={asset.altText || asset.name} />
      ) : (
        <p className="figure-gone">
          {t('The picture this figure used is no longer in the library. The writing around it is untouched.')}
        </p>
      )}
      <figcaption>
        <span className="figure-number">{t('Figure {number}', { number: number ?? '—' })}</span>
        <input
          aria-label={t('Figure {number} caption', { number: number ?? '' })}
          placeholder={t('What prints under it')}
          value={element.text}
          readOnly={readOnly}
          onChange={(event) => onCaption(event.target.value)}
        />
        {!readOnly ? (
          <button
            type="button"
            className="ghost small danger"
            title={t('Take the figure out of the writing. The picture stays in the library.')}
            onClick={onRemove}
          >
            {t('Remove')}
          </button>
        ) : null}
      </figcaption>
    </figure>
  );
}


/**
 * Turning a passage into characterization without leaving the page (addendum 08
 * §7, stage 4).
 *
 * **Nothing here is a decision the writer has to make twice.** The people who
 * speak in the beat come first in the list, the trait can be named rather than
 * chosen, and the passage arrives already in the box and editable — because what
 * a writer wants to file is usually a *reading* of the line rather than the line
 * itself: *leaves a small tip* from *she counts out four coins*.
 *
 * What comes out is green immediately: `captureFromScript` makes the item and
 * pins it here in one go, so the writer is never asked to go and say where the
 * thing they were just looking at was.
 */
function FileAsCharacterization({
  file,
  beat,
  elementId,
  passage,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  beat: Beat;
  elementId: ManuscriptElementId;
  passage: string;
  onUpdate: BeatBodyProps['onUpdate'];
  onClose(): void;
}) {
  const here = useMemo(() => new Set(peopleInBeat(file, beat.id).map((id) => id as string)), [file, beat.id]);
  const cast = useMemo(
    () =>
      workingCast(file)
        // Whoever speaks in this beat first: a guess about what is likely, and
        // never a filter, since a beat can characterize somebody silent in it.
        .sort((a, b) => Number(here.has(b.id as string)) - Number(here.has(a.id as string))),
    [file, here],
  );

  const [characterId, setCharacterId] = useState<CharacterId | ''>(cast[0]?.id ?? '');
  const [traitId, setTraitId] = useState<string>('');
  const [newTrait, setNewTrait] = useState('');
  const [text, setText] = useState(passage);

  const traits = file.characterTraits.filter(
    (trait) => (trait.characterId as string) === (characterId as string) && !trait.archived,
  );

  const save = () => {
    if (characterId === '' || text.trim().length === 0) return;
    onUpdate((current) =>
      captureFromScript(current, {
        characterId,
        traitId: traitId === '' ? null : (traitId as CharacterTraitId),
        ...(traitId === '' && newTrait.trim().length > 0 ? { newTraitName: newTrait.trim() } : {}),
        text,
        beatId: beat.id,
        elementId,
      }).file,
    );
    onClose();
  };

  if (cast.length === 0) {
    return (
      <div className="caught-dialog" role="dialog" aria-label={t('Make this a character moment')}>
        <p className="muted small">{t('Nobody is in the cast yet — add a character and this has somewhere to go.')}</p>
        <div className="caught-actions">
          <button type="button" className="ghost small" onClick={onClose}>
            {t('Close')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={t('Make this a character moment')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <label className="field">
        <span>{t('Who this shows')}</span>
        <select
          autoFocus
          aria-label={t('Character')}
          value={characterId as string}
          onChange={(event) => {
            setCharacterId(event.target.value as CharacterId);
            setTraitId('');
          }}
        >
          {cast.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
              {here.has(person.id as string) ? ` — ${t('in this {sub}', { sub: subWords(file.project.format).sub })}` : ''}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>{t('What it is an example of')}</span>
        <select aria-label={t('Trait')} value={traitId} onChange={(event) => setTraitId(event.target.value)}>
          <option value="">{t('Not filed yet')}</option>
          {traits.map((trait) => (
            <option key={trait.id} value={trait.id}>
              {trait.name}
            </option>
          ))}
        </select>
      </label>

      {/* Naming a new trait here is §7's requirement: the fast path must not
          stop to send somebody off to make a folder first. */}
      {traitId === '' ? (
        <label className="field">
          <span>{t('Or name a new trait')}</span>
          <input
            aria-label={t('New trait')}
            placeholder={t('Greedy, never asks for help')}
            value={newTrait}
            onChange={(event) => setNewTrait(event.target.value)}
          />
        </label>
      ) : null}

      <label className="field">
        <span>{t('How it shows — in your words')}</span>
        <textarea
          aria-label={t('How it shows')}
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>

      <p className="muted small">
        {t('The line stays as it is. This goes in green, pinned here.')}
      </p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="button" className="ghost small" disabled={text.trim().length === 0} onClick={save}>
          {t('Add it')}
        </button>
      </div>
    </div>
  );
}

/**
 * Filing a passage in the book's index, from the writing (addendum 10 §6).
 *
 * The same right-click as the Character Creator's and deliberately the same
 * shape, because it is the same act — *this passage is about that* — pointed at
 * the back of the book instead of at a person.
 *
 * Two things differ, and both are the module's rules arriving in the interface.
 * **The heading is the writer's words and never the passage's**, so the box
 * starts empty rather than pre-filled with the line: an index whose headings
 * were the sentences they came from would be a concordance. And **the passage
 * is shown rather than offered for editing** — the Character Creator lets it be
 * rewritten because what is filed there is the writer's *reading* of the line,
 * while a quote here is what the page said, kept for recognising the mark later
 * and for nothing else.
 *
 * No page number is asked for and none is shown, because there is none to
 * store: where this lands is worked out from the pagination every time, and the
 * line under the buttons says so — a writer expecting to type a number should
 * find out here rather than wonder later why nothing asked.
 */
function FileInIndex({
  file,
  beatId,
  elementId,
  passage,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  beatId: BeatId;
  elementId: ManuscriptElementId;
  passage: string;
  onUpdate: BeatBodyProps['onUpdate'];
  onClose(): void;
}) {
  const [term, setTerm] = useState('');
  const [subTerm, setSubTerm] = useState('');
  const [principal, setPrincipal] = useState(false);

  const headings = useMemo(() => headingsSoFar(file), [file]);
  // The sub-headings of whatever heading is being typed — which is empty until
  // the heading is one the book already has, and that is the honest answer.
  const subs = useMemo(() => (term.trim().length > 0 ? subHeadingsUnder(file, term) : []), [file, term]);

  const save = () => {
    if (term.trim().length === 0) return;
    onUpdate(
      (current) =>
        markForIndex(current, {
          term,
          subTerm,
          beatId,
          elementId,
          // What the page said when it was marked. For reading, never for
          // finding — the mark is anchored to the element, not to these words.
          quote: passage,
          principal,
        }).file,
    );
    onClose();
  };

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={t('Index this passage')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <label className="field">
        <span>{t('Index it under')}</span>
        <input
          autoFocus
          aria-label={t('Heading')}
          list="vcwriter-index-headings"
          placeholder={t('lamp, the')}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              save();
            }
          }}
        />
      </label>
      <datalist id="vcwriter-index-headings">
        {headings.map((heading) => (
          <option key={heading} value={heading} />
        ))}
      </datalist>

      <label className="field">
        <span>{t('Under a sub-heading (optional)')}</span>
        <input
          aria-label={t('Sub-heading')}
          list="vcwriter-index-subheadings"
          placeholder={t('cleaning of')}
          value={subTerm}
          onChange={(event) => setSubTerm(event.target.value)}
        />
      </label>
      <datalist id="vcwriter-index-subheadings">
        {subs.map((sub) => (
          <option key={sub} value={sub} />
        ))}
      </datalist>

      <label className="check">
        <input
          type="checkbox"
          checked={principal}
          onChange={(event) => setPrincipal(event.target.checked)}
        />
        <span>{t('This is the principal discussion — set bold in the index')}</span>
      </label>

      <p className="index-quote">{passage}</p>

      <p className="muted small">
        {t('The page number is worked out when the book is laid out, and follows the writing on its own.')}
      </p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="button" className="ghost small" disabled={term.trim().length === 0} onClick={save}>
          {t('Index it')}
        </button>
      </div>
    </div>
  );
}

/**
 * **Into the glossary or the appendix, from the page being read** (addendum 20
 * §17b, from Ken: *for the appendix and the glossary and the index in the book
 * view as you're reading it you can pick a word and when you use the right
 * click menu you can say add to appendix add to index add to glossary*).
 *
 * One dialog for the two, because they are one act with two destinations and
 * two dialogs would be two answers to *what does picking a word do here*. The
 * index's is its own (`FileInIndex`) and stays its own: it asks for a heading,
 * a sub-heading and whether the discussion is the principal one, none of which
 * either of these has.
 *
 * What it says before it does anything is `glossaryCaptureOffer` /
 * `appendixCaptureOffer` — including the fact a writer would not guess, that
 * the book has no such page yet and pressing this makes one.
 */
function CollectIntoBackMatter({
  file,
  kind,
  passage,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  kind: 'glossary' | 'appendix';
  passage: string;
  onUpdate: BeatBodyProps['onUpdate'];
  onClose(): void;
}) {
  // The picked words are the term, and they are editable: a writer drags
  // through *the Fresnel lens* and means *Fresnel lens*.
  const [term, setTerm] = useState(passage.trim());
  const [meaning, setMeaning] = useState('');
  const appendices = useMemo(() => appendicesOf(file), [file]);
  const [into, setInto] = useState<string>(() => (appendices[0]?.part.id as string) ?? '');

  const offer =
    kind === 'glossary'
      ? glossaryCaptureOffer(file, term)
      : appendixCaptureOffer(file, passage, into || undefined);

  const save = () => {
    if (!offer.can) return;
    onUpdate((current) =>
      kind === 'glossary'
        ? captureToGlossary(current, term, meaning)
        : captureToAppendix(current, passage, into || undefined),
    );
    onClose();
  };

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={kind === 'glossary' ? t('Add to the glossary') : t('Add to the appendix')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      {kind === 'glossary' ? (
        <>
          <label className="field">
            <span>{t('The term')}</span>
            <input
              autoFocus
              aria-label={t('The term')}
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  save();
                }
              }}
            />
          </label>
          {/* **The definition is never written for you** (§17a): it is the
              work, and one nobody wrote would stand in the book under the
              author's name. It may be written here, or left for the page. */}
          <label className="field">
            <span>{t('What it means (optional — you can write it on the page)')}</span>
            <textarea
              aria-label={t('What it means')}
              rows={3}
              value={meaning}
              onChange={(event) => setMeaning(event.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <p className="index-quote">{passage}</p>
          {/* Absent where the book has none or one: a picker over a single
              appendix is a control with nothing to choose. */}
          {appendices.length > 1 ? (
            <label className="field">
              <span>{t('Into')}</span>
              <select aria-label={t('Which appendix')} value={into} onChange={(event) => setInto(event.target.value)}>
                {appendices.map((one) => (
                  <option key={one.part.id as string} value={one.part.id as string}>
                    Appendix {one.label}
                    {partTitle(one.part).trim().length > 0 ? ` — ${partTitle(one.part)}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </>
      )}

      {/* One sentence, the domain's: that the page does not exist yet and
          this would make it is part of what a press would do, not a second
          notice under it. */}
      <p className="muted small">{offer.refusal ?? offer.says}</p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="button" className="ghost small" disabled={!offer.can} onClick={save}>
          {kind === 'glossary' ? t('Add the term') : t('Add the passage')}
        </button>
      </div>
    </div>
  );
}

/**
 * Making a passage a setup point or the payoff, from the writing (the Setups &
 * Payoffs spec §4).
 *
 * The third thing the right-click can do, and the same shape as the other two
 * on purpose: *this passage is that*, pointed at a promise the story has made
 * rather than at a person or an index heading.
 *
 * **Which of the two it is, is the only question that matters here**, so it is
 * the control with the largest type. Everything else — where it landed, whether
 * it counts, how many the payoff still wants — is worked out afterwards from
 * the story order and shown in the Research panel, because none of it is
 * something a writer in the middle of a scene should have to answer.
 *
 * A payoff can be named before any of its setups are written, so the record
 * list includes every active record and a way to start a new one without
 * leaving the page.
 */
/**
 * The tag menu (addendum 02 §4b): exported because the scene's own screen
 * opens the **same** dialog rather than growing a second way to link a
 * setup — two screens that can make a promise are two answers to what a
 * promise is.
 */
export function PlantSetupOrPayoff({
  file,
  beatId,
  passage,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  beatId: BeatId;
  passage: string;
  onUpdate: BeatBodyProps['onUpdate'];
  onClose(): void;
}) {
  const records = useMemo(
    () => setupsBoard(file).map((row) => ({ record: row.record, readiness: row.readiness })),
    [file],
  );
  const [recordId, setRecordId] = useState<SetupPayoffId | ''>(records[0]?.record.id ?? '');
  const [newTitle, setNewTitle] = useState('');
  const [kind, setKind] = useState<'setup' | 'payoff'>('setup');
  const [note, setNote] = useState('');

  const chosen = records.find((row) => (row.record.id as string) === (recordId as string)) ?? null;

  const save = () => {
    const title = newTitle.trim();
    if (recordId === '' && title.length === 0) return;
    onUpdate((current) => {
      // A record named here is made first, so the point has somewhere to go —
      // and the whole act is one update, so a failure leaves neither behind.
      let next = current;
      let target = recordId as SetupPayoffId | '';
      if (target === '') {
        next = addSetupPayoff(next, { title, description: '' });
        target = next.setupsPayoffs[next.setupsPayoffs.length - 1]!.id;
      }
      const description = note.trim().length > 0 ? note.trim() : passage;
      return kind === 'setup'
        ? addSetupPoint(next, {
            setupPayoffId: target,
            description,
            location: ref('beat', beatId as string),
            strength: 'written',
            excerpt: passage,
          })
        : recordPayoff(next, {
            setupPayoffId: target,
            description,
            location: ref('beat', beatId as string),
            excerpt: passage,
          });
    });
    onClose();
  };

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={t('Make this a setup or a payoff')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="plant-kind" role="radiogroup" aria-label={t('What this passage is')}>
        {(['setup', 'payoff'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={kind === option}
            className={kind === option ? 'plant-choice on' : 'plant-choice'}
            onClick={() => setKind(option)}
          >
            {option === 'setup' ? t('A setup point') : t('The payoff')}
          </button>
        ))}
      </div>

      <label className="field">
        <span>{t('For which payoff')}</span>
        <select
          autoFocus
          aria-label={t('Payoff')}
          value={recordId as string}
          onChange={(event) => setRecordId(event.target.value as SetupPayoffId | '')}
        >
          {records.map((row) => (
            <option key={row.record.id} value={row.record.id}>
              {row.record.title} — {row.readiness.count}
            </option>
          ))}
          <option value="">{t('Something new…')}</option>
        </select>
      </label>

      {/* Naming a new payoff here is the same requirement §7 has elsewhere: the
          fast path must not stop to send somebody off to make a record first. */}
      {recordId === '' ? (
        <label className="field">
          <span>{t('What has to land')}</span>
          <input
            aria-label={t('New payoff')}
            placeholder={t('The gun in the drawer fires')}
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
          />
        </label>
      ) : null}

      <label className="field">
        <span>{t('What this one does — in your words')}</span>
        <input
          aria-label={t('What this point does')}
          placeholder={kind === 'setup' ? t('She notices the drawer is locked') : t('She fires it')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>

      <p className="index-quote">{passage}</p>

      <p className="muted small">
        {chosen && kind === 'setup'
          ? t('{says} Whether this one counts depends on where it falls against the payoff.', { says: chosen.readiness.says })
          : t('Only setups that fall before the payoff count towards it.')}
      </p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button
          type="button"
          className="ghost small"
          disabled={recordId === '' && newTitle.trim().length === 0}
          onClick={save}
        >
          {kind === 'setup' ? t('Plant it') : t('Pay it off')}
        </button>
      </div>
    </div>
  );
}

/**
 * Tagging a passage under a theme or a motif, from the writing (addendum 12 §4).
 *
 * **Theme and motif are separate choices, not one picker with a filter.** §2 of
 * that spec is emphatic about this and it is right: they are different kinds of
 * thing, and the one interface that treated them alike would be the place the
 * distinction started to rot. So the kind is chosen first, in the largest type,
 * and the list underneath is that kind's list and nothing else.
 *
 * A theme or a motif can be named here — §10's requirement that a writer is not
 * made to predefine everything before writing. Nothing is classified for them:
 * the spec forbids auto-classifying a highlighted passage, and there is no
 * guess in this dialog to forbid.
 */
function TagThematic({
  file,
  beatId,
  elementId,
  passage,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  beatId: BeatId;
  elementId: ManuscriptElementId;
  passage: string;
  onUpdate: BeatBodyProps['onUpdate'];
  onClose(): void;
}) {
  const [kind, setKind] = useState<ThematicKind>('theme');
  const [ownerId, setOwnerId] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [motifType, setMotifType] = useState<MotifType>('visual');
  const [note, setNote] = useState('');

  // The readings, so something deleted cannot be tagged (addendum 24 §2).
  const list = kind === 'theme' ? themesInOrder(file) : motifsInOrder(file);
  // Choosing a kind changes what the list is, so the selection goes with it —
  // a theme id left standing in a motif picker is a control that lies.
  const chosen = list.find((one) => (one.id as string) === ownerId) ?? list[0] ?? null;
  const targetId = chosen ? (chosen.id as string) : '';

  // One of this name already in the graveyard (addendum 24 §5m). Typing it
  // again used to make a second of it, with its own occurrence list and
  // nothing to reconcile the two.
  const alreadyBuried = targetId === '' ? buriedThematicNamed(file, kind, newName) : null;

  const save = () => {
    const name = newName.trim();
    if (targetId === '' && name.length === 0) return;
    onUpdate((current) => {
      let next = current;
      let owner = targetId;
      if (owner === '') {
        const buried = buriedThematicNamed(next, kind, name);
        if (buried) {
          // Put the one that exists back rather than making a rival: it comes
          // with everything that was on it, occurrences included.
          next = restoreFromGraveyard(next, { kind, id: buried.id as string });
          owner = buried.id as string;
        } else if (kind === 'theme') {
          const made = addTheme(next, { name });
          next = made.file;
          owner = made.theme.id as string;
        } else {
          const made = addMotif(next, { name, motifType });
          next = made.file;
          owner = made.motif.id as string;
        }
      }
      return tagPassage(next, {
        kind,
        ownerId: owner,
        beatId,
        elementId,
        quote: passage,
        note: note.trim(),
      }).file;
    });
    onClose();
  };

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={t('Tag a theme or a motif')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="plant-kind" role="radiogroup" aria-label={t('Theme or motif')}>
        {(['theme', 'motif'] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={kind === option}
            className={kind === option ? 'plant-choice on' : 'plant-choice'}
            onClick={() => {
              setKind(option);
              setOwnerId('');
            }}
          >
            {option === 'theme' ? t('A theme') : t('A motif')}
          </button>
        ))}
      </div>

      <label className="field">
        <span>{kind === 'theme' ? t('Which theme') : t('Which motif')}</span>
        <select
          autoFocus
          aria-label={kind === 'theme' ? t('Theme') : t('Motif')}
          value={targetId}
          onChange={(event) => setOwnerId(event.target.value)}
        >
          {list.map((one) => (
            <option key={one.id} value={one.id as string}>
              {one.name || (kind === 'theme' ? t('Untitled theme') : t('Untitled motif'))}
            </option>
          ))}
          <option value="">{t('Something new…')}</option>
        </select>
      </label>

      {targetId === '' ? (
        <>
          <label className="field">
            <span>{kind === 'theme' ? t('The idea it carries') : t('What recurs')}</span>
            <input
              aria-label={kind === 'theme' ? t('New theme') : t('New motif')}
              placeholder={kind === 'theme' ? t('What a town owes its dead') : t('the bell')}
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
            />
          </label>
          {/* Said before the press, so the button's word is not a surprise. */}
          {alreadyBuried ? (
            <p className="muted small">
              {tr('{name} is in the graveyard. Tagging this puts it back rather than starting a second one — it comes with everything that was on it.', { name: alreadyBuried.name })}
            </p>
          ) : null}

          {/* A motif's own field, asked only of a motif — which is the whole of
              why these are two kinds rather than one with a flag. Absent where
              the record already exists: its kind is not being chosen again. */}
          {kind === 'motif' && !alreadyBuried ? (
            <label className="field">
              <span>{t('What kind of thing')}</span>
              <select
                aria-label={t('Motif type')}
                value={motifType}
                onChange={(event) => setMotifType(event.target.value as MotifType)}
              >
                {MOTIF_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </>
      ) : null}

      <label className="field">
        <span>{t('What this moment does (optional)')}</span>
        <input
          aria-label={t('What this moment does')}
          placeholder={kind === 'theme' ? t('This is where it turns') : t('The first time it is heard')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>

      <p className="index-quote">{passage}</p>

      <p className="muted small">
        {t('The passage stays as it is. This records where it was met — cut the writing and the occurrence says so rather than vanishing.')}
      </p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button
          type="button"
          className="ghost small"
          disabled={targetId === '' && newName.trim().length === 0}
          onClick={save}
        >
          {t('Tag it')}
        </button>
      </div>
    </div>
  );
}

/**
 * *Add to Research ▸ Links* — a moment of the script into a narrative thread
 * (addendum 15 §11).
 *
 * §11 names the two things this has to do — **Create New Link** and **Add to
 * Existing Link** — and they are one control here rather than two menu items,
 * because the choice is *which thread*, and *a new one* is an answer to that
 * question. The same shape the theme and the setup dialogs use, for the same
 * reason: a writer who has to decide between two menu entries before they can
 * see the list of threads is being asked to remember what they have.
 *
 * The relationship is only asked when the thread is new, and defaults to
 * sequence. A dependency asserts a cause, and choosing one for a thread that
 * has a single moment in it is choosing before there is anything to choose
 * between.
 */
function AddToThread({
  file,
  beatId,
  elementId,
  passage,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  beatId: BeatId;
  elementId: ManuscriptElementId;
  passage: string;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
}) {
  const threads = useMemo(() => threadsInOrder(file), [file]);
  const [threadId, setThreadId] = useState<string>(threads[0]?.id ?? '');
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState<ThreadRelationship>('sequence');
  const [note, setNote] = useState('');

  const chosen = threads.find((one) => one.id === threadId) ?? null;
  const making = threadId === '';
  // `captureToThread` puts a buried thread of this name back rather than
  // making a second (addendum 24 §5n); this says so before the press.
  const alreadyBuried = making ? buriedThreadNamed(file, name) : null;

  const save = () => {
    if (making && name.trim().length === 0) return;
    onUpdate((current) =>
      captureToThread(current, {
        beatId,
        elementId,
        threadId: making ? null : (threadId as StoryThreadId),
        name: name.trim(),
        note: note.trim(),
        relationship,
      }).file,
    );
    onClose();
  };

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={t('Add to a link')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <label className="field">
        <span>{t('Which thread')}</span>
        <select
          autoFocus
          aria-label={t('Thread')}
          value={threadId}
          onChange={(event) => setThreadId(event.target.value)}
        >
          {threads.map((one) => (
            <option key={one.id} value={one.id as string}>
              {one.name || t('Untitled thread')}
            </option>
          ))}
          <option value="">{t('A new thread…')}</option>
        </select>
      </label>

      {making ? (
        <>
          <label className="field">
            <span>{t('What runs through the story')}</span>
            <input
              aria-label={t('New thread')}
              placeholder={t('The key')}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {alreadyBuried ? (
            <p className="muted small">
              {tr('{name} is in the graveyard. This puts it back with its moments rather than starting a second one.', { name: alreadyBuried.name })}
            </p>
          ) : null}
          {/* Only asked of a new thread, and only ever *sequence* by default:
              an order is not a cause, and nothing is drawn for a dependency
              until the writer says what relies on what. Absent where the
              thread already exists: what its connectors mean is already
              settled, and asking again would offer to change it by accident. */}
          <label className="field" hidden={Boolean(alreadyBuried)}>
            <span>{t('What the connectors mean')}</span>
            <select
              aria-label={t('Relationship')}
              value={relationship}
              onChange={(event) => setRelationship(event.target.value as ThreadRelationship)}
            >
              {THREAD_RELATIONSHIPS.map((one) => (
                <option key={one} value={one}>
                  {one === 'sequence' ? t('Sequence — the order it unfolds') : t('Dependency — what relies on what')}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : chosen ? (
        <p className="muted small">{describeThread(file, chosen)}</p>
      ) : null}

      <label className="field">
        <span>{t('What this moment is (optional)')}</span>
        <input
          aria-label={t('What this moment is')}
          placeholder={t('The key first appears')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>

      <p className="index-quote">{passage}</p>

      <p className="muted small">
        {t('Where it sits on the timeline is read from the script, so moving the scene moves the moment and there is nothing to put back in order.')}
      </p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button
          type="button"
          className="ghost small"
          disabled={making && name.trim().length === 0}
          onClick={save}
        >
          {t('Add it')}
        </button>
      </div>
    </div>
  );
}

/**
 * Putting a picture from the library into the writing (addendum 16 §9).
 *
 * It goes in **after the line the writer right-clicked**, which is the whole
 * reason this is on the manuscript's menu rather than a button on the graphics
 * screen: a figure has a place in the reading order, and the only person who
 * knows where it goes is the one looking at the paragraph it belongs under.
 *
 * The caption arrives as the picture's and is then the placement's own — so
 * editing it here never reaches the library, and the same diagram can be
 * captioned twice in one book without either caption changing the other.
 *
 * There is no number to choose. It is counted in reading order (§3).
 */
function PutAFigureHere({
  file,
  beatId,
  afterElementId,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  beatId: BeatId;
  afterElementId: ManuscriptElementId;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
}) {
  const graphics = useMemo(() => graphicsInOrder(file), [file]);
  const [assetId, setAssetId] = useState<string>(graphics[0]?.id ?? '');
  const chosen = graphics.find((one) => (one.id as string) === assetId) ?? null;
  /** Empty means *take the picture's*, so the field starts where §9 says. */
  const [caption, setCaption] = useState<string | null>(null);
  const words = caption ?? chosen?.caption ?? '';

  const save = () => {
    if (!chosen) return;
    onUpdate((current) =>
      placeFigure(current, {
        beatId,
        assetId: chosen.id as AssetId,
        afterElementId,
        caption: words,
      }).file,
    );
    onClose();
  };

  return (
    <div
      className="caught-dialog"
      role="dialog"
      aria-label={t('Put a figure here')}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <label className="field">
        <span>{t('Which picture')}</span>
        <select
          autoFocus
          aria-label={t('Picture')}
          value={assetId}
          onChange={(event) => {
            setAssetId(event.target.value);
            // Back to the new picture's own caption: a caption left over from
            // the last one would be a sentence about a different diagram.
            setCaption(null);
          }}
        >
          {graphics.map((one) => (
            <option key={one.id} value={one.id as string}>
              {one.name || t('Untitled')}
            </option>
          ))}
        </select>
      </label>

      {chosen ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="figure-choice" src={chosen.data} alt={chosen.altText || chosen.name} />
      ) : null}

      <label className="field">
        <span>{t('Caption')}</span>
        <input
          aria-label={t('Caption')}
          placeholder={t('What prints under it')}
          value={words}
          onChange={(event) => setCaption(event.target.value)}
        />
      </label>

      {chosen && chosen.altText.trim().length === 0 ? (
        <p className="muted small">
          {t('Nothing is written down about what this shows. A reader who cannot see it gets the caption and no more — the graphics screen is where to say it.')}
        </p>
      ) : null}

      <p className="muted small">
        {t('It goes in after the line you clicked, and is numbered by where it falls. Moving the chapter renumbers it.')}
      </p>

      <div className="caught-actions">
        <button type="button" className="ghost small" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="button" className="ghost small" disabled={!chosen} onClick={save}>
          {t('Put it in')}
        </button>
      </div>
    </div>
  );
}

/** The paragraph's words, invisible, with the marked stretches coloured: drawn under the ink. */
function HighlightLayer({ text, marks }: { text: string; marks: readonly TextHighlight[] | null }) {
  if (!marks || marks.length === 0) return null;
  const sorted = [...marks].filter((one) => one.end > one.start).sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let at = 0;
  sorted.forEach((mark, index) => {
    const start = Math.max(mark.start, at);
    const end = Math.min(mark.end, text.length);
    if (end <= start) return;
    if (start > at) parts.push(text.slice(at, start));
    parts.push(
      <mark key={index} className={`hl hl-${mark.kind}`}>
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  });
  if (at < text.length) parts.push(text.slice(at));
  return (
    <div className="ink hl-layer" aria-hidden="true">
      {parts}
    </div>
  );
}
