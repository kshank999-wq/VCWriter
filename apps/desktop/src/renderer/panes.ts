import { N_ } from './i18n';
/**
 * Where the sections of the workspace sit, and which of them are out
 * (addendum 02 §8).
 *
 * The workspace has four places a section can be: the tall column down one
 * side, the two stacked halves of the stage beside it, and the narrow column
 * on the far side. Which section is in which is the writer's business, not
 * the program's — someone cutting a sequence wants the tracks big and the
 * script small, someone drafting wants the opposite — so the arrangement is
 * a preference, and any section can be swapped with any other.
 *
 * A section can also leave the workspace entirely for a window of its own,
 * which is what makes a second monitor useful. That is the `PaneKey` below:
 * the four sections plus research and any number of beats, each of which
 * keys on its own id so two beats can be open at once.
 */

import { isProseFormat, nounsFor, type ProjectFormat } from '@vcwriter/domain';

export type PaneId = 'script' | 'viewer' | 'tracks' | 'inspector';
export type SlotId = 'left' | 'top' | 'bottom' | 'right';

export type Arrangement = Record<SlotId, PaneId>;

export const PANE_IDS: PaneId[] = ['script', 'viewer', 'tracks', 'inspector'];
export const SLOT_IDS: SlotId[] = ['left', 'top', 'bottom', 'right'];

/**
 * **The working surface takes the stage; the overview sits under it.**
 *
 * This was the other way round — the viewer on top and the tracks beneath —
 * and Ken named why that is backwards: *the plot tracks are the ones we're
 * going to be working with, and the timeline viewer is basically an
 * overview*. A screen is arranged around what a writer's hands are on, and
 * the thing you act on should not be the strip at the foot.
 *
 * Two things follow from the swap rather than being arranged separately, and
 * that is the argument for doing it here rather than in the markup. The
 * **Inspector comes with it**: it stands in the top row beside whatever is
 * there, and it describes the scene or beat you have selected — which you
 * select on the tracks, so it was a column beside the overview and is now a
 * column beside the work. And the stage's **divider now sizes the tracks**,
 * since it has always sized whatever is on top, which is the whole of Ken's
 * *I want to be able to adjust the height of it too*.
 */
export const DEFAULT_ARRANGEMENT: Arrangement = {
  left: 'script',
  top: 'tracks',
  bottom: 'viewer',
  right: 'inspector',
};

export const PANE_NAMES: Record<PaneId, string> = {
  script: N_('Script'),
  viewer: N_('Timeline & Viewer'),
  tracks: N_('Plot tracks'),
  inspector: N_('Inspector'),
};

/**
 * The sections, named for the format in hand.
 *
 * A novel and a short story are written as a manuscript, not a script, and
 * the section that shows the finished pages is called what the work is
 * called (spec §6.4). Nothing else changes: it is the same section doing the
 * same thing, under the name its writer uses for it.
 */
export const paneNamesFor = (format: ProjectFormat | null): Record<PaneId, string> => {
  // Read from the format's own nouns, so a new prose format names its pages
  // without this file being told it exists (addendum 16 §1).
  if (format && isProseFormat(format)) return { ...PANE_NAMES, script: nounsFor(format).manuscript };
  // Short form is written on a sheet, not in a script, and the strip under it
  // is a timeline rather than a set of plot tracks — a commercial has no
  // subplot to track (addendum 05 §1, §3).
  if (format === 'short_form') return { ...PANE_NAMES, script: N_('Sheet'), tracks: N_('Timeline') };
  return PANE_NAMES;
};

/** What the finished pages are called in this format. */
export const scriptWordFor = (format: ProjectFormat | null): string => {
  if (format && isProseFormat(format)) return nounsFor(format).manuscript.toLowerCase();
  if (format === 'short_form') return 'sheet';
  return 'script';
};

export const SLOT_NAMES: Record<SlotId, string> = {
  left: N_('Side column'),
  top: N_('Stage, top'),
  bottom: N_('Stage, bottom'),
  right: N_('Far column'),
};

/** Which place a section is currently in. */
export const slotOf = (arrangement: Arrangement, pane: PaneId): SlotId =>
  (SLOT_IDS.find((slot) => arrangement[slot] === pane) ?? 'left') as SlotId;

/**
 * Put a section in a place. Whatever was there takes the place it came from,
 * so the four sections stay in the four places and nothing is ever displaced
 * into nowhere.
 */
export const movePane = (arrangement: Arrangement, pane: PaneId, to: SlotId): Arrangement => {
  const from = slotOf(arrangement, pane);
  if (from === to) return arrangement;
  return { ...arrangement, [from]: arrangement[to], [to]: pane };
};

/**
 * A remembered arrangement, made safe. A preference written by an older
 * version — or by hand — must not be able to lose a section or show one
 * twice, so anything that is not a complete permutation falls back.
 */
export const normaliseArrangement = (value: unknown): Arrangement => {
  if (!value || typeof value !== 'object') return DEFAULT_ARRANGEMENT;
  const candidate = value as Record<string, unknown>;
  const seen = new Set<string>();
  for (const slot of SLOT_IDS) {
    const pane = candidate[slot];
    if (typeof pane !== 'string' || !PANE_IDS.includes(pane as PaneId) || seen.has(pane)) {
      return DEFAULT_ARRANGEMENT;
    }
    seen.add(pane);
  }
  return { ...(candidate as unknown as Arrangement) };
};

// ------------------------------------------------------------ windows of one

/**
 * A section in a window of its own. Beats carry the beat's id.
 *
 * The rooms — research, the Outliner, the Story Sculptor, the Editors and, on
 * a game, the narrative map — are here for the same reason the four sections
 * are: each is a whole screen's work done *beside* the writing rather than in
 * it, which is exactly what a second monitor is for. They cover the whole
 * workspace when they are opened over it, so a writer with two screens was
 * covering the script to look at the board they were building it from.
 */
export type PaneKey =
  | PaneId
  | 'research'
  | 'outliner'
  | 'sculptor'
  | 'editors'
  | 'narrative'
  | 'layout'
  | 'sorter'
  | `beat:${string}`
  | `folder:${string}`;

/** The rooms: whole screens rather than sections of the workspace. */
export const ROOM_PANES = [
  'research',
  'outliner',
  'sculptor',
  'editors',
  'narrative',
  'layout',
  'sorter',
] as const;
export type RoomPane = (typeof ROOM_PANES)[number];

export const isRoomPane = (pane: string): pane is RoomPane =>
  (ROOM_PANES as readonly string[]).includes(pane);

export const beatPane = (beatId: string): PaneKey => `beat:${beatId}`;

export const beatIdOf = (pane: string): string | null =>
  pane.startsWith('beat:') ? pane.slice('beat:'.length) : null;

/** What each room is called, in the one place that decides it. */
export const ROOM_NAMES: Record<RoomPane, string> = {
  research: N_('Research'),
  outliner: N_('Outliner'),
  sculptor: N_('Story Sculptor'),
  editors: N_('Editors'),
  narrative: N_('Narrative map'),
  layout: N_('Layout'),
  sorter: N_('Note Sorter'),
};

/** What a window of this section calls itself, before the project is known. */
export const paneTitle = (pane: string, format: ProjectFormat | null = null): string => {
  if (isRoomPane(pane)) return ROOM_NAMES[pane];
  // A novel's window of one is a Passage, a script's a Beat (16 December).
  if (beatIdOf(pane)) return nounsFor(format ?? 'screenplay').sub;
  if (pane.startsWith('folder:')) return N_('Research folder');
  return paneNamesFor(format)[pane as PaneId] ?? 'VC Writer';
};
