import type { ProjectFile } from './project-file.js';
import { adaptationOf, copyFor, draftOf, linkedNovelOrder, liveLinks, resolveAnchor } from './adaptation.js';
import { NOT_COPIED, OUTLINER_KEY, baselineAfterCopy, materialFingerprint, materialKeys } from './adaptation-material.js';
import { carryMaterial } from './adaptation.js';
import { moveUnit, updateCharacter } from './mutations.js';
import { unitsInStoryOrder } from './selectors.js';
import type { Adaptation, AdaptationLink } from './entities/adaptation.js';
import type { CharacterId, StructuralUnitId } from './ids.js';

/**
 * **Keeping the two in step** (the adaptation spec, Phase 4: change tracking).
 *
 * The screenplay never updates itself. When linked novel text changes, the
 * app flags it and the writer chooses: *Update*, *Keep mine* or *Unlink*. An
 * Update never overwrites an edit made in the screenplay without asking.
 * Everything here is worked out from the two files as they are now, so a flag
 * goes away when its cause does, and taking a scene off *Screenplay version*
 * shows at once what changed in the novel meanwhile.
 */

const now = () => new Date().toISOString();

const withAdaptation = (file: ProjectFile, adaptationId: string, change: (one: Adaptation) => Adaptation): ProjectFile => ({
  ...file,
  adaptations: (file.adaptations ?? []).map((one) => (one.id === adaptationId ? { ...change(one), updatedAt: now() } : one)),
});

const novelParagraph = (file: ProjectFile, elementId: string): string | null => {
  for (const beat of file.beats) {
    const found = beat.manuscript.elements.find((one) => (one.id as string) === elementId);
    if (found) return found.text;
  }
  return null;
};

interface Placed {
  unitId: string;
  text: string;
  type: string;
  isNote: boolean;
}

/** Where a link's screenplay end is now, and what it says: a line, or a Thought's note. */
const screenplayEnd = (draft: ProjectFile, id: string): Placed | null => {
  for (const beat of draft.beats) {
    const found = beat.manuscript.elements.find((one) => (one.id as string) === id);
    if (found) return { unitId: beat.unitId as string, text: found.text, type: found.type, isNote: false };
  }
  const note = (draft.innerLifeNotes ?? []).find((one) => one.id === id);
  return note ? { unitId: note.unitId, text: note.passage, type: 'note', isNote: true } : null;
};

/** Whether a link's screenplay end carries the sent words (not a cue made from the speaker's name). */
const carriesWords = (link: AdaptationLink, end: Placed) =>
  end.isNote || !(end.type === 'character' && link.label !== 'character');

// Spacing, and the comma or stop a line ends on (lines sent before Phase 3 kept the comma), are no edit.
const same = (a: string, b: string) => {
  const plain = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/[,.]$/, '');
  return plain(a) === plain(b);
};

/** The words the passage has become: the old range, widened by whatever was edited across it. */
export const newRangeFor = (link: AdaptationLink, paragraph: string): { start: number; end: number } => {
  const old = link.sourceParagraph;
  if (old === null || old === undefined) return { start: 0, end: paragraph.length };
  let head = 0;
  while (head < old.length && head < paragraph.length && old[head] === paragraph[head]) head += 1;
  let tail = 0;
  while (tail < old.length - head && tail < paragraph.length - head && old[old.length - 1 - tail] === paragraph[paragraph.length - 1 - tail]) tail += 1;
  const delta = paragraph.length - old.length;
  const start = Math.max(0, Math.min(link.anchor.start, head));
  const end = Math.min(paragraph.length, Math.max(link.anchor.end + delta, paragraph.length - tail));
  return end > start ? { start, end } : { start: 0, end: paragraph.length };
};

export interface PassageChange {
  /** The first link's id: the change's handle. */
  key: string;
  kind: 'changed' | 'source_removed';
  links: AdaptationLink[];
  label: AdaptationLink['label'];
  novelElementId: string;
  /** The words as sent. */
  oldText: string;
  /** The words now (Changed only). */
  newText: string;
  newRange: { start: number; end: number } | null;
  /** The screenplay's copy as it stands. */
  screenplayText: string;
  /** What the screenplay's copy was when sent: different means the writer edited it there. */
  screenplayEdited: boolean;
  screenplayUnitId: string;
}

/** Scenes the writer marked Screenplay version, that still exist. */
const versionScenes = (adaptation: Adaptation) => new Set(adaptation.screenplayVersionUnits ?? []);

/**
 * **Every flag** on an adaptation's links: *Changed* where the linked novel
 * words were edited, *Source removed* where their paragraph was deleted. A
 * line sent with its speaker's cue counts once. Scenes marked Screenplay
 * version raise none; links whose screenplay line is gone have returned their
 * passage to Unhandled and raise none either.
 */
export const passageChanges = (novel: ProjectFile, adaptation: Adaptation): PassageChange[] => {
  const draft = draftOf(adaptation);
  const quiet = versionScenes(adaptation);
  const groups = new Map<string, AdaptationLink[]>();
  for (const link of liveLinks(adaptation)) {
    const key = `${link.anchor.elementId}|${link.anchor.start}|${link.anchor.quote}|${link.sentAt}|${link.label}`;
    groups.set(key, [...(groups.get(key) ?? []), link]);
  }
  const out: PassageChange[] = [];
  for (const links of groups.values()) {
    const first = links[0]!;
    const ends = links.map((link) => ({ link, end: screenplayEnd(draft, link.screenplayElementId)! }));
    if (ends.every(({ end }) => quiet.has(end.unitId))) continue;
    const words = ends.find(({ link, end }) => carriesWords(link, end)) ?? ends[0]!;
    const paragraph = novelParagraph(novel, first.anchor.elementId);
    const base = {
      key: first.id,
      links,
      label: first.label,
      novelElementId: first.anchor.elementId,
      oldText: first.sourceText,
      screenplayText: words.end.text,
      screenplayEdited: !same(words.end.text, words.end.isNote ? first.sourceText : copyFor(first.label, first.sourceText)),
      screenplayUnitId: words.end.unitId,
    };
    if (paragraph === null) {
      out.push({ ...base, kind: 'source_removed', newText: '', newRange: null });
      continue;
    }
    if (resolveAnchor(novel, first.anchor)) continue;
    const range = newRangeFor(first, paragraph);
    out.push({ ...base, kind: 'changed', newText: paragraph.slice(range.start, range.end), newRange: range });
  }
  return out;
};

/** The novel paragraphs with a Changed flag: their margin reads Changed. */
export const changedParagraphs = (novel: ProjectFile, adaptation: Adaptation): Set<string> =>
  new Set(passageChanges(novel, adaptation).filter((one) => one.kind === 'changed').map((one) => one.novelElementId));

const reanchor = (novel: ProjectFile, change: PassageChange) => (link: AdaptationLink): AdaptationLink => {
  if (!change.links.some((one) => one.id === link.id) || !change.newRange) return link;
  const paragraph = novelParagraph(novel, change.novelElementId) ?? '';
  return {
    ...link,
    anchor: { elementId: change.novelElementId, start: change.newRange.start, end: change.newRange.end, quote: change.newText },
    sourceText: change.newText,
    sourceParagraph: paragraph,
  };
};

/**
 * **Update**: the screenplay's copy takes the novel's new words, in its own
 * conventions. When the copy was edited in the screenplay, nothing happens
 * unless `overwrite` says the writer chose the novel's version over theirs.
 */
export const updateFromNovel = (novel: ProjectFile, adaptationId: string, key: string, choice: { overwrite?: boolean } = {}): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  const change = adaptation ? passageChanges(novel, adaptation).find((one) => one.key === key && one.kind === 'changed') : null;
  if (!adaptation || !change) return novel;
  if (change.screenplayEdited && !choice.overwrite) return novel;
  let draft = draftOf(adaptation);
  for (const link of change.links) {
    const end = screenplayEnd(draft, link.screenplayElementId);
    if (!end || !carriesWords(link, end)) continue;
    if (end.isNote) {
      draft = { ...draft, innerLifeNotes: draft.innerLifeNotes.map((note) => (note.id === link.screenplayElementId ? { ...note, passage: change.newText, updatedAt: now() } : note)) };
      continue;
    }
    const text = copyFor(link.label, change.newText);
    draft = {
      ...draft,
      beats: draft.beats.map((beat) =>
        beat.manuscript.elements.some((one) => (one.id as string) === link.screenplayElementId)
          ? { ...beat, manuscript: { ...beat.manuscript, elements: beat.manuscript.elements.map((one) => ((one.id as string) === link.screenplayElementId ? { ...one, text } : one)) } }
          : beat,
      ),
    };
  }
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, draft, links: one.links.map(reanchor(novel, change)) }));
};

/** **Keep mine**: the screenplay stays as it is, and the link follows the novel's new words. */
export const keepScreenplayVersion = (novel: ProjectFile, adaptationId: string, key: string): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  const change = adaptation ? passageChanges(novel, adaptation).find((one) => one.key === key && one.kind === 'changed') : null;
  if (!change) return novel;
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, links: one.links.map(reanchor(novel, change)) }));
};

/** **Unlink**: the screenplay keeps its line; the link (and its flag) goes. */
export const unlinkChange = (novel: ProjectFile, adaptationId: string, key: string): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  const change = adaptation ? passageChanges(novel, adaptation).find((one) => one.key === key) : null;
  if (!change) return novel;
  const ids = new Set(change.links.map((link) => link.id));
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, links: one.links.filter((link) => !ids.has(link.id)) }));
};

// ------------------------------------------------------ Screenplay version

/**
 * **Screenplay version**: a scene that tells it differently. It keeps its link
 * (Show source still works) but raises no change flags until the mark is
 * taken off, when whatever changed meanwhile shows at once.
 */
export const setScreenplayVersion = (novel: ProjectFile, adaptationId: string, screenplayUnitId: string, on: boolean): ProjectFile =>
  withAdaptation(novel, adaptationId, (one) => {
    const rest = (one.screenplayVersionUnits ?? []).filter((id) => id !== screenplayUnitId);
    return { ...one, screenplayVersionUnits: on ? [...rest, screenplayUnitId] : rest };
  });

/** The screenplay scenes that came from the novel, with whether each is marked Screenplay version. */
export const linkedScreenplayScenes = (adaptation: Adaptation): { unitId: string; title: string; version: boolean }[] => {
  const draft = draftOf(adaptation);
  const linked = new Set<string>();
  for (const link of liveLinks(adaptation)) {
    const end = screenplayEnd(draft, link.screenplayElementId);
    if (end) linked.add(end.unitId);
  }
  const quiet = versionScenes(adaptation);
  return unitsInStoryOrder(draft)
    .filter((unit) => linked.has(unit.id as string))
    .map((unit, index) => ({ unitId: unit.id as string, title: unit.title.trim() || `Scene ${index + 1}`, version: quiet.has(unit.id as string) }));
};

// ------------------------------------------------------------- scene moves

const screenplayFor = (adaptation: Adaptation): Map<string, string> => {
  const draft = draftOf(adaptation);
  const present = new Set(draft.units.map((unit) => unit.id as string));
  const out = new Map<string, string>();
  for (const one of adaptation.sceneLinks) if (present.has(one.screenplayUnitId) && !out.has(one.novelUnitId)) out.set(one.novelUnitId, one.screenplayUnitId);
  return out;
};

/**
 * **A novel scene moved**: the links stay, and the app offers to move the
 * matching screenplay scenes into the novel's order — off by default, and
 * asked once per move. Null when nothing moved, or the screenplay already
 * runs in the novel's order.
 */
export const sceneMoveOffer = (novel: ProjectFile, adaptation: Adaptation): { order: string[] } | null => {
  const order = linkedNovelOrder(novel, adaptation.sceneLinks);
  const seen = adaptation.novelSceneOrder ?? [];
  if (order.join('|') === seen.join('|')) return null;
  const map = screenplayFor(adaptation);
  const wanted = order.map((id) => map.get(id)).filter((id): id is string => Boolean(id));
  const actual = unitsInStoryOrder(draftOf(adaptation)).map((unit) => unit.id as string).filter((id) => wanted.includes(id));
  return wanted.join('|') === actual.join('|') ? null : { order };
};

/** Move the screenplay's matching scenes into the novel's order; scenes of its own stay where they are. */
export const followSceneMoves = (novel: ProjectFile, adaptationId: string): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  if (!adaptation) return novel;
  const order = linkedNovelOrder(novel, adaptation.sceneLinks);
  const map = screenplayFor(adaptation);
  const wanted = [...new Set(order.map((id) => map.get(id)).filter((id): id is string => Boolean(id)))];
  let draft = draftOf(adaptation);
  const current = unitsInStoryOrder(draft).map((unit) => unit.id as string);
  const slots = current.map((id, index) => (wanted.includes(id) ? index : -1)).filter((index) => index >= 0);
  const final = [...current];
  slots.forEach((slot, index) => {
    final[slot] = wanted[index]!;
  });
  final.forEach((unitId, index) => {
    const unit = draft.units.find((one) => (one.id as string) === unitId)!;
    draft = moveUnit(draft, { unitId: unit.id as StructuralUnitId, toTrackId: unit.trackId, index });
  });
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, draft, novelSceneOrder: order }));
};

/** Leave the screenplay's order as it is; this move is not offered again. */
export const keepSceneOrder = (novel: ProjectFile, adaptationId: string): ProjectFile =>
  withAdaptation(novel, adaptationId, (one) => ({ ...one, novelSceneOrder: linkedNovelOrder(novel, one.sceneLinks) }));

// -------------------------------------------------------- character renames

/**
 * **A character renamed in the novel**: offer to rename the linked screenplay
 * character. A rename in the screenplay never touches the novel, and is no
 * reason to ask.
 */
export const renameOffers = (
  novel: ProjectFile,
  adaptation: Adaptation,
): { novelCharacterId: string; screenplayCharacterId: string; from: string; to: string }[] => {
  const draft = draftOf(adaptation);
  return adaptation.characterLinks.flatMap((link) => {
    const person = novel.characters.find((one) => (one.id as string) === link.novelCharacterId);
    const played = draft.characters.find((one) => (one.id as string) === link.screenplayCharacterId);
    if (!person || !played || link.novelNameAtLink === null || person.name === link.novelNameAtLink) return [];
    return [{ novelCharacterId: link.novelCharacterId, screenplayCharacterId: link.screenplayCharacterId, from: played.name, to: person.name }];
  });
};

const answered = (novel: ProjectFile, adaptationId: string, novelCharacterId: string, draft?: ProjectFile): ProjectFile => {
  const name = novel.characters.find((one) => (one.id as string) === novelCharacterId)?.name ?? null;
  return withAdaptation(novel, adaptationId, (one) => ({
    ...one,
    ...(draft ? { draft } : {}),
    characterLinks: one.characterLinks.map((link) => (link.novelCharacterId === novelCharacterId ? { ...link, novelNameAtLink: name } : link)),
  }));
};

/** Rename the screenplay character, and their cues with them (an extension such as (V.O.) stays). */
export const followRename = (novel: ProjectFile, adaptationId: string, novelCharacterId: string): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  const offer = adaptation ? renameOffers(novel, adaptation).find((one) => one.novelCharacterId === novelCharacterId) : null;
  if (!adaptation || !offer) return novel;
  let draft = updateCharacter(draftOf(adaptation), offer.screenplayCharacterId as CharacterId, { name: offer.to });
  const oldCue = offer.from.toUpperCase();
  draft = {
    ...draft,
    beats: draft.beats.map((beat) => ({
      ...beat,
      manuscript: {
        ...beat.manuscript,
        elements: beat.manuscript.elements.map((one) =>
          one.type === 'character' && (one.characterId as string | null) === offer.screenplayCharacterId && one.text.toUpperCase().startsWith(oldCue)
            ? { ...one, text: `${offer.to.toUpperCase()}${one.text.slice(oldCue.length)}` }
            : one,
        ),
      },
    })),
  };
  return answered(novel, adaptationId, novelCharacterId, draft);
};

/** Keep the screenplay's name; this rename is not offered again. */
export const keepScreenplayName = (novel: ProjectFile, adaptationId: string, novelCharacterId: string): ProjectFile =>
  answered(novel, adaptationId, novelCharacterId);

// ---------------------------------------- Outliner, Research and Sculptor

export interface MaterialChange {
  key: string;
  kind: 'new' | 'changed';
  /** Edited in the screenplay as well: both versions are shown, and nothing is overwritten silently. */
  both: boolean;
  title: string;
  novelSummary: string;
  screenplaySummary: string;
}

const summary = (file: ProjectFile, key: string): { title: string; text: string } => {
  if (key === OUTLINER_KEY) {
    const items = (file.outlines ?? []).reduce((total, outline) => total + outline.items.length, 0);
    const nodes = (file.boards ?? []).reduce((total, board) => total + board.nodes.length, 0);
    return { title: 'Outliner and Sculptor', text: `${items} outline items · ${nodes} Sculptor cards` };
  }
  const item = file.researchItems.find((one) => `research:${one.id}` === key);
  return { title: item?.title ?? '', text: item ? item.body.slice(0, 280) : '' };
};

/** The fingerprints as they stand now, for an export made before the baseline was kept. */
export const startMaterialBaseline = (novel: ProjectFile, adaptationId: string): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  if (!adaptation || !adaptation.screenplayPath || Object.keys(adaptation.materialBaseline ?? {}).length > 0) return novel;
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, materialBaseline: baselineAfterCopy(novel, draftOf(one)) }));
};

/**
 * **Sending more later**: the novel's Outliner, Research and Sculptor items
 * that are new or changed since they were last copied. Only after the first
 * export — before it, the export copies everything.
 */
export const materialChanges = (novel: ProjectFile, adaptation: Adaptation): MaterialChange[] => {
  if (!adaptation.screenplayPath) return [];
  const draft = draftOf(adaptation);
  const baseline = adaptation.materialBaseline ?? {};
  if (Object.keys(baseline).length === 0) return [];
  const out: MaterialChange[] = [];
  for (const key of materialKeys(novel)) {
    const novelPrint = materialFingerprint(novel, key)!;
    const base = baseline[key];
    const sp = materialFingerprint(draft, key);
    const there = summary(novel, key);
    const here = sp ? summary(draft, key) : { title: '', text: '' };
    if (!base) {
      out.push({ key, kind: 'new', both: false, title: there.title, novelSummary: there.text, screenplaySummary: '' });
      continue;
    }
    if (base.novel === novelPrint) continue;
    const notCopied = base.screenplay === NOT_COPIED && !sp;
    out.push({
      key,
      kind: notCopied ? 'new' : 'changed',
      both: !notCopied && (sp ?? NOT_COPIED) !== base.screenplay,
      title: there.title,
      novelSummary: there.text,
      screenplaySummary: here.text,
    });
  }
  return out;
};

/**
 * Bring the chosen items over. An item edited on both sides comes over only
 * when listed in `overwrite` — the writer chose the novel's version.
 */
export const bringMaterialOver = (novel: ProjectFile, adaptationId: string, keys: readonly string[], overwrite: readonly string[] = []): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  if (!adaptation) return novel;
  const changes = new Map(materialChanges(novel, adaptation).map((one) => [one.key, one]));
  const take = keys.filter((key) => changes.has(key) && (!changes.get(key)!.both || overwrite.includes(key)));
  if (take.length === 0) return novel;
  let draft = draftOf(adaptation);
  for (const key of take) {
    if (key === OUTLINER_KEY) {
      draft = carryMaterial(draft, novel, adaptation, { research: false, outlineAndSculptor: true });
      continue;
    }
    const item = novel.researchItems.find((one) => `research:${one.id}` === key);
    if (!item) continue;
    const category = novel.researchCategories.find((one) => one.id === item.categoryId);
    const categories =
      category && !draft.researchCategories.some((one) => one.id === category.id) ? [...draft.researchCategories, category] : draft.researchCategories;
    const exists = draft.researchItems.some((one) => one.id === item.id);
    draft = {
      ...draft,
      researchCategories: categories,
      researchItems: exists ? draft.researchItems.map((one) => (one.id === item.id ? item : one)) : [...draft.researchItems, item],
    };
  }
  const fresh = baselineAfterCopy(novel, draft, take);
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, draft, materialBaseline: { ...one.materialBaseline, ...fresh } }));
};

/** Not now: these stop showing until they change again. */
export const skipMaterial = (novel: ProjectFile, adaptationId: string, keys: readonly string[]): ProjectFile => {
  const adaptation = adaptationOf(novel, adaptationId);
  if (!adaptation) return novel;
  const draft = draftOf(adaptation);
  const next: Record<string, { novel: string; screenplay: string }> = { ...adaptation.materialBaseline };
  for (const key of keys) {
    const novelPrint = materialFingerprint(novel, key);
    if (novelPrint) next[key] = { novel: novelPrint, screenplay: materialFingerprint(draft, key) ?? NOT_COPIED };
  }
  return withAdaptation(novel, adaptationId, (one) => ({ ...one, materialBaseline: next }));
};

/** All of it in one count, for the page's Changes button. */
export const changeCount = (novel: ProjectFile, adaptation: Adaptation): number =>
  passageChanges(novel, adaptation).length +
  (sceneMoveOffer(novel, adaptation) ? 1 : 0) +
  renameOffers(novel, adaptation).length +
  materialChanges(novel, adaptation).length;
