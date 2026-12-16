import { newId } from './ids.js';
import { nowIso } from './entities/common.js';
import { initialOrderKeys, orderKeyBetween } from './ordering.js';
import { beatSchema, structuralUnitSchema } from './entities/structure.js';
import { characterSchema } from './entities/character.js';
import { researchItemSchema } from './entities/research.js';
import { manuscriptElementSchema } from './entities/manuscript.js';
import { assetSchema } from './entities/asset.js';
import { storyMarkerSchema } from './entities/structure.js';
import { createProjectFile } from './project-file.js';
import { CHARACTER_TYPES, characterCategoriesInOrder } from './characters.js';
import { CHAPTER_HEAD, bareCue, type ImportedScript } from './importing.js';
import { BARE_LABEL } from './import-docx.js';
import { defaultSplit, type PassageSplit } from './import-plan.js';
import type { ProjectFile } from './project-file.js';
import { defaultUnitKind } from './project-file.js';
import { defaultMarkerKind } from './markers.js';
import { isCollection, isProseFormat } from './formats.js';
import type { ProjectFormat } from './entities/project.js';
import type { Beat, StoryMarker, StructuralUnit } from './entities/structure.js';
import type { Character, CharacterCategory } from './entities/character.js';
import type { ResearchItem } from './entities/research.js';
import type { ManuscriptElement } from './entities/manuscript.js';
import type { Asset } from './entities/asset.js';
import { citationSchema, referenceSchema, type Citation, type Reference } from './entities/reference.js';
import { readNotes } from './note-parts.js';
import type {
  AssetId,
  BeatId,
  CharacterCategoryId,
  CharacterId,
  CitationId,
  ReferenceId,
  TrackId,
  ManuscriptElementId,
  ProjectId,
  ResearchItemId,
  StoryMarkerId,
  StructuralUnitId,
} from './ids.js';

/**
 * Turning a script that was read into a project you can work in
 * (addendum 02 §18).
 *
 * The point of importing is not to hold somebody else's pages. It is to
 * arrive with **the thing already broken up**: a scene per slugline, a beat
 * to write in, the cast filed under headings, and every location on the
 * research shelf. A script that imports as one long block of text has not
 * been imported, it has been pasted.
 *
 * One scene per slugline, one beat per scene. A scene is what the script
 * says it is; how it divides into beats is the writer's own reading, and
 * guessing at it would be inventing structure that is not in the document.
 */

export interface ImportOptions {
  format?: ProjectFormat;
  /** Title and author for the project, when the file did not carry them. */
  title?: string;
  author?: string;
  /** File the cast under the project's headings by how much they speak. */
  fileCast?: boolean;
  /** Write each location up as a research note, under Locations. */
  keepLocations?: boolean;
  /** A character with at least this many speeches is a main character. */
  mainAtLeast?: number;
  /**
   * On the short-story format (addendum 22 §2): `one` reads the document as a
   * single story, its headings dividing it into sections; `many` makes a
   * story of each chapter heading, a collection. Ignored elsewhere.
   */
  stories?: 'one' | 'many';
  /** How much of a chapter goes in a beat (addendum 33); the format's own answer by default. */
  passages?: PassageSplit;
}

export interface ImportResult {
  file: ProjectFile;
  scenes: number;
  beats: number;
  characters: number;
  locations: number;
  words: number;
}

const wordsIn = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

/**
 * Who is a main character.
 *
 * By speeches, because that is the only evidence a script actually offers.
 * The threshold is a share of the busiest part rather than a fixed number,
 * so a half-hour comedy and a two-hour feature both come out sensibly: the
 * leads speak in the same order of magnitude as the busiest, the minor parts
 * do not. Everything is a proposal — the writer refiles anyone in a click.
 */
const headingFor = (speeches: number, busiest: number, mainAtLeast: number): string[] => {
  // Named in the action and never given a line: an extra, by the only
  // evidence the script offers. Somebody who never speaks is precisely who a
  // writer does not need to flesh out.
  if (speeches === 0) return [CHARACTER_TYPES.extra, CHARACTER_TYPES.minor];
  if (speeches >= mainAtLeast || speeches >= busiest * 0.4) return [CHARACTER_TYPES.main];
  // The band between the leads and the small parts is *recurring* in a series,
  // which is the distinction a series actually makes — and simply minor
  // anywhere else, which is why the fallback is named rather than positional.
  if (speeches >= busiest * 0.12) return [CHARACTER_TYPES.recurring, CHARACTER_TYPES.minor];
  return [CHARACTER_TYPES.minor];
};

/**
 * The first of those headings the project actually has.
 *
 * **Asked for by name rather than by position.** The headings are a list that
 * grows — the last tier arrived that way — and arithmetic on *how many* there are
 * silently refiles a whole tier the day one more appears. Each band names its
 * second choice too, because a screenplay has no *recurring* heading and the
 * band below the leads is plainly minor there, not an extra.
 */
const namedHeading = (
  headings: readonly CharacterCategory[],
  names: readonly string[],
): CharacterCategoryId | null => {
  for (const name of names) {
    const found = headings.find((heading) => heading.name === name);
    if (found) return found.id;
  }
  return headings.at(-1)?.id ?? null;
};

export interface MaterialiseOptions {
  projectId: ProjectId;
  trackId: TrackId;
  format: ProjectFormat;
  timestamp: string;
  /** The cast by name, so a cue binds to its character. */
  byName: ReadonlyMap<string, CharacterId>;
  /** The order key the first unit follows; null for the start of an empty story. */
  after: string | null;
  /** "Chapter 3" / "Sc. 3" on each unit — for a new project, never for a story added to one. */
  sequenceLabels: boolean;
  /**
   * What a prose document's headings become (addendum 22 §2). `markers`, the
   * default, makes each one a chapter — or a story, in a collection.
   * `sections` keeps the document as **one** story: the headings still divide
   * it into sections, the first is the story's own title and is not repeated,
   * and each later one stays in the manuscript as a heading, so no words are
   * lost to the choice.
   *
   * `stories` is a collection read as one (addendum 22 §8): **a named heading
   * begins a story and a bare numeral never does.** *I*, *1*, *One* is how a
   * short story divides inside itself (addendum 21 §10), so a numeral made a
   * story carries no name at all — a collection numbers nothing, so there is
   * no label either — and the writer is handed a row with nothing on it. It
   * stays a heading in the words instead, the way `sections` keeps one.
   */
  headings?: 'markers' | 'sections' | 'stories';
  /**
   * How much of a chapter goes in a beat (addendum 33). Defaults to the
   * format's own answer, so every caller that existed before the choice did
   * reads as it did.
   */
  passages?: PassageSplit;
}

export interface Materialised {
  units: StructuralUnit[];
  beats: Beat[];
  /** On a prose format, a chapter marker per headed scene (addendum 19 §1). */
  markers: StoryMarker[];
  /** A picture the document carried, one asset each, named by its figure. */
  assets: Asset[];
  words: number;
}

const openingWords = (text: string, count = 6): string => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  return words.length <= count ? words.join(' ') : `${words.slice(0, count).join(' ')}…`;
};

/**
 * A section's elements as beats, **one paragraph each** (addendum 21 §10,
 * as Ken asked for it the second time): a paragraph is the unit a writer
 * moves, splits a scene at and drags into a new one, so it arrives as the
 * unit the timeline works in. A heading inside a section opens the beat
 * the paragraph after it is in, since a heading alone is not a beat; a
 * scene break rides at the end of the beat before it, being where the
 * writer said that stretch pauses. Each beat is titled with its opening
 * words, which is authoring metadata and never printed: a name to find it
 * by on the timeline, not a line of the book.
 */
export const beatsFrom = (elements: readonly ManuscriptElement[]): { elements: ManuscriptElement[]; title: string }[] => {
  const out: { elements: ManuscriptElement[]; title: string }[] = [];
  let open: ManuscriptElement[] = [];
  const close = () => {
    if (open.length === 0) return;
    const first = open.find((element) => element.type === 'paragraph' || element.type === 'blockquote' || element.type === 'heading');
    out.push({ elements: open, title: openingWords(first?.text ?? '') });
    open = [];
  };
  for (const element of elements) {
    if (element.type === 'scene_break') {
      // Ends the beat before it; with nothing before, it opens the next.
      if (out.length > 0 && open.length === 0) out[out.length - 1]!.elements.push(element);
      else {
        open.push(element);
        close();
      }
      continue;
    }
    if (element.type === 'heading') {
      close();
      open.push(element);
      continue;
    }
    open.push(element);
    close();
  }
  close();
  return out.length > 0 ? out : [{ elements: [], title: '' }];
};

/**
 * A chapter's elements as beats, **one scene each** (16 December, with the
 * Fictionary importer). Fictionary divides a chapter into scenes at a break
 * line of the writer's choosing — `* * *` — so this is offered beside the
 * chapter in one piece, which is where every import starts. The break stays
 * at the end of the scene before it, as `beatsFrom` keeps it, so the book
 * prints exactly as it did.
 */
export const sceneBeatsFrom = (elements: readonly ManuscriptElement[]): { elements: ManuscriptElement[]; title: string }[] => {
  const out: { elements: ManuscriptElement[]; title: string }[] = [];
  let open: ManuscriptElement[] = [];
  const close = () => {
    const words = open.some((element) => element.type !== 'scene_break' && element.text.trim().length > 0);
    // A break with no words of its own: one closing the chapter belongs to
    // the scene before it, and one opening it rides into the first scene.
    if (!words && out.length === 0) return;
    if (!words) out[out.length - 1]!.elements.push(...open);
    else {
      const first = open.find((element) => element.type === 'paragraph' || element.type === 'blockquote' || element.type === 'heading');
      out.push({ elements: open, title: openingWords(first?.text ?? '') });
    }
    open = [];
  };
  for (const element of elements) {
    open.push(element);
    if (element.type === 'scene_break') close();
  }
  close();
  return out.length > 0 ? out : [{ elements: [], title: '' }];
};

/**
 * The scenes of a read script as records: a unit per scene, a beat per unit
 * holding the elements, the pictures as assets, and on a prose format a
 * chapter marker per heading. Shared by building a project (below) and by
 * adding a story to a collection (`collection.ts`), so the two cannot differ
 * about what an element becomes.
 */
export const materialiseScenes = (script: ImportedScript, options: MaterialiseOptions): Materialised => {
  const { projectId, trackId, format, timestamp, byName } = options;
  const scenes = script.scenes.filter(
    (scene) => scene.heading.trim().length > 0 || scene.elements.length > 0,
  );
  const fresh = options.after === null ? initialOrderKeys(Math.max(1, scenes.length)) : [];
  let previous = options.after;

  const units: StructuralUnit[] = [];
  const beats: Beat[] = [];
  const markers: StoryMarker[] = [];
  const assets: Asset[] = [];
  const prose = isProseFormat(format);
  /**
   * Whether this scene's heading becomes a marker rather than a line of the
   * manuscript — which is also what decides who owns the division's name.
   * Asked per scene rather than per document, because `stories` answers it
   * from the heading itself: a named one begins a story, a numeral does not.
   */
  const marksHere = (heading: string): boolean => {
    if (!prose) return false;
    if (options.headings === 'sections') return false;
    if (options.headings === 'stories') return !BARE_LABEL.test(heading.trim());
    return true;
  };
  let words = 0;

  scenes.forEach((scene, index) => {
    const markersHere = marksHere(scene.heading);
    const unitId = newId<StructuralUnitId>();
    const orderKey = options.after === null ? (fresh[index] ?? orderKeyBetween(null, null)) : orderKeyBetween(previous, null);
    previous = orderKey;
    units.push(
      structuralUnitSchema.parse({
        id: unitId,
        projectId,
        trackId,
        kind: defaultUnitKind(format),
        // The slugline is the scene's title as well as its first line: the
        // heading prints, the title is what the timeline shows.
        //
        // **A chapter is named once.** Where a marker carries the name it is
        // `chapterName`'s — *The Road* out of *Chapter One: The Road*, and
        // nothing out of *Chapter Two*, the number being derived — so keeping
        // the raw heading here put two spellings of one chapter on one
        // screen, the markers row reading *CHAPTER 1 · THE ROAD* over a
        // chapters row reading *CHAPTER ONE: THE ROAD*.
        title: prose && markersHere ? chapterName(scene.heading) : scene.heading.trim(),
        // **Nothing stored may claim a derived number** (addendum 02 §12a).
        // A screenplay's scene number is a real convention and nothing works
        // it out, so `Sc. 4` is written down; a chapter's number is read off
        // where the chapter falls, and writing `Chapter 4` beside it is a
        // second answer free to disagree — which it did the moment anything
        // stood in front of chapter one, the timeline drawing *CHAPTER 1 ·
        // THE ROAD* on its markers row and *Chapter 2* on the row under it.
        sequenceLabel:
          options.sequenceLabels && defaultUnitKind(format) !== 'chapter' ? `Sc. ${index + 1}` : '',
        status: 'draft_complete',
        orderKey,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    );

    const elements: ManuscriptElement[] = [];
    if (scene.heading.trim().length > 0) {
      if (prose && !markersHere) {
        // One story: the first heading is its title, said on the marker the
        // caller places; every later one stays a heading in the words.
        //
        // **Unless it is a bare label** (addendum 20 §9j, from Ken: *page two
        // is actually Roman numeral one*). A story called *I.* is not a story
        // anybody named — it is the first chapter of one named somewhere else,
        // usually by the file on disk. Dropping it as the title lost the
        // numeral, so the first chapter of every imported story had no
        // opening while the rest did.
        //
        // In `stories` the only heading that reaches here *is* a bare label,
        // so it is kept wherever it falls: the numeral is the division inside
        // the story and the story's own name comes from the document.
        if (index > 0 || BARE_LABEL.test(scene.heading.trim())) {
          elements.push(
            manuscriptElementSchema.parse({ id: newId<ManuscriptElementId>(), type: 'heading', text: chapterName(scene.heading) || scene.heading.trim() }),
          );
        }
      } else if (prose) {
        // A book's chapter heading is a story marker, not a line of the
        // manuscript (addendum 19 §1): the marker carries the chapter page
        // and the contents page reads it. Its number is derived, so a
        // heading that is only "Chapter 3" leaves the title empty.
        markers.push(
          storyMarkerSchema.parse({
            id: newId<StoryMarkerId>(),
            projectId,
            unitId,
            kind: defaultMarkerKind(format),
            title: chapterName(scene.heading),
            createdAt: timestamp,
            updatedAt: timestamp,
          }),
        );
      } else {
        elements.push(
          manuscriptElementSchema.parse({
            id: newId<ManuscriptElementId>(),
            type: 'scene_heading',
            text: scene.heading.trim(),
          }),
        );
      }
    }
    for (const element of scene.elements) {
      words += wordsIn(element.text);
      // A picture the document carried goes into the library once, and the
      // figure names it (addendum 16 §9): cutting the figure keeps the
      // picture, as it does for one placed by hand.
      let assetId: AssetId | null = null;
      if (element.picture) {
        assetId = newId<AssetId>();
        assets.push(
          assetSchema.parse({
            id: assetId,
            projectId,
            kind: 'image',
            name: element.picture.name,
            data: element.picture.dataUrl,
            width: element.picture.width,
            height: element.picture.height,
            createdAt: timestamp,
            updatedAt: timestamp,
          }),
        );
      }
      elements.push(
        manuscriptElementSchema.parse({
          id: newId<ManuscriptElementId>(),
          type: element.type,
          text: element.text,
          // Bound to the character so read-back can voice it (§10).
          // Through the bare cue: MAEVE, MAEVE (V.O.) and MAEVE (CONT'D) are
          // one person, and binding on the text as typed left every extended
          // cue in the script attached to nobody.
          characterId: element.type === 'character' ? (byName.get(bareCue(element.text)) ?? null) : null,
          attributes: {
            // What the document said about how the words were set — the
            // face, the size, the alignment — kept as data (addendum 21 §3).
            ...(element.attributes ?? {}),
            ...(element.dual ? { dual: true } : {}),
            // Marked so the writer can be shown what to look at, and so a
            // later pass can find every line the reader was unsure of.
            ...(element.guessed ? { imported_guess: true } : {}),
            ...(assetId ? { assetId } : {}),
          },
        }),
      );
    }

    // **A chapter is one beat, a beat per scene, or a beat per paragraph**
    // (addendum 33; the scene, Fictionary's unit, from Ken, 16 December).
    // §10 made every paragraph a beat at Ken's ask, which is right for a
    // short story worked over scene by scene and unreadable on a novel —
    // four hundred pages arriving as four hundred beats. So the format
    // answers unless the writer said otherwise, and a script's scene stays
    // one beat as it always has.
    const split = prose ? (options.passages ?? defaultSplit(format)) : 'chapter';
    const passages =
      split === 'paragraph' ? beatsFrom(elements) : split === 'scene' ? sceneBeatsFrom(elements) : [{ elements, title: '' }];
    const keys = initialOrderKeys(Math.max(1, passages.length));
    passages.forEach((passage, at) => {
      beats.push(
        beatSchema.parse({
          id: newId<BeatId>(),
          projectId,
          unitId,
          title: passage.title,
          status: 'written',
          orderKey: keys[at] ?? orderKeyBetween(null, null),
          manuscript: { elements: passage.elements },
          revisionName: 'Imported',
          createdAt: timestamp,
          updatedAt: timestamp,
        }),
      );
    });
  });

  return { units, beats, markers, assets, words };
};

/**
 * Build a project from a script that has been read.
 *
 * A new project rather than a merge into an open one: an import is a
 * document arriving, and dropping somebody else's script into the middle of
 * one you are writing is not something anybody asks for by accident.
 */
export const buildProjectFromImport = (script: ImportedScript, options: ImportOptions = {}): ImportResult => {
  const format = options.format ?? 'screenplay';
  const title = (options.title ?? script.title ?? '').trim() || 'Untitled';
  const author = (options.author ?? script.author ?? '').trim();

  const base = createProjectFile({ title, format, author });
  const timestamp = nowIso();
  const projectId = base.project.id;
  const trackId = base.tracks[0]?.id as TrackId;

  // ------------------------------------------------------------- the cast
  const headings = characterCategoriesInOrder(base);
  const busiest = script.characters[0]?.speeches ?? 0;
  const describe = (person: { speeches: number; scenes: number }): string =>
    person.speeches === 0
      ? // Named in the action and never given a line. Said plainly, because a
        // writer looking down the cast list should be able to see at a glance
        // which of these the script actually hands a speech to.
        `Named in the action, with no lines. ${person.scenes} ${person.scenes === 1 ? 'scene' : 'scenes'}.`
      : `${person.speeches} ${person.speeches === 1 ? 'speech' : 'speeches'} across ${person.scenes} ${person.scenes === 1 ? 'scene' : 'scenes'}.`;
  const mainAtLeast = options.mainAtLeast ?? 12;
  const byName = new Map<string, CharacterId>();

  // In order of how much they speak, so the busiest part reads first here too.
  const characters: Character[] = script.characters.map((person) => {
    const id = newId<CharacterId>();
    byName.set(person.name, id);
    const heading =
      options.fileCast === false
        ? null
        : (namedHeading(headings, headingFor(person.speeches, busiest, mainAtLeast)) ?? null);
    return characterSchema.parse({
      id,
      projectId,
      name: person.name,
      // The fuller name the action introduced them by. An alias rather than
      // the name, because the name has to stay what the manuscript cues with.
      aliases: person.aliases ?? [],
      // What the script itself says about them: how much they carry.
      description: describe(person),
      categoryId: heading,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  });

  // -------------------------------------------------------- scenes & beats
  const oneStory = isCollection(format) && options.stories !== 'many';
  const made = materialiseScenes(script, {
    projectId,
    trackId,
    format,
    timestamp,
    byName,
    after: null,
    sequenceLabels: true,
    ...(oneStory ? { headings: 'sections' as const } : {}),
    // A collection read as one: a named heading begins a story and a numeral
    // divides it (addendum 22 §8).
    ...(isCollection(format) && !oneStory ? { headings: 'stories' as const } : {}),
    ...(options.passages ? { passages: options.passages } : {}),
  });
  const { units, beats, assets, words } = made;
  // A single story is one marker over all its sections, named as the story
  // (addendum 22 §2): the document's first heading where it had one, else
  // the title. A collection has the marker per heading the builder made.
  const firstHeading = chapterName(script.scenes.find((scene) => scene.heading.trim().length > 0)?.heading ?? '');
  /** What a story brought in as a whole document is called. */
  const storyName = firstHeading || script.title.trim() || title;
  const storyMarker = (unitId: StructuralUnitId, named: string): StoryMarker =>
    storyMarkerSchema.parse({
      id: newId<StoryMarkerId>(),
      projectId,
      unitId,
      kind: 'chapter',
      title: named,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
  /**
   * **A collection's first story begins at its first section** (addendum 22
   * §8). A document that opens before its first named heading — front matter,
   * a dedication, an epigraph — otherwise leaves sections in front of every
   * story, and a section no story claims is one **nothing lists**: absent from
   * the Stories rail and from Layout's, while the book draws its pages under
   * whatever division follows them (addendum 20 §9w). From the writer's chair
   * that is two stories merged into one and named after the second, which is
   * what Ken reported.
   *
   * So the first story is pulled back onto the first section rather than the
   * words being left outside it — the opening of a story is part of that
   * story, and nothing is invented — and a reading that found no story at all
   * makes the whole document one, named off the document. It is here rather
   * than in a repair a caller must remember, because this is the one place a
   * collection's stories are made.
   */
  const collectionMarkers = (): StoryMarker[] => {
    const first = units[0];
    if (!first) return [];
    if (oneStory) return [storyMarker(first.id, storyName)];
    const stories = made.markers.filter((marker) => marker.kind === 'chapter');
    const opening = stories[0];
    if (!opening) return [storyMarker(first.id, storyName)];
    if (opening.unitId === first.id) return made.markers;
    return made.markers.map((marker) => (marker.id === opening.id ? { ...marker, unitId: first.id } : marker));
  };
  const markers: StoryMarker[] = isCollection(format) ? collectionMarkers() : made.markers;

  // ---------------------------------------------------------- the locations
  //
  // **A heading is not a place** (addendum 33). `summarise` reads the
  // locations off the scene headings, which in a screenplay are sluglines and
  // in a manuscript are the chapters — so importing a novel filed *Chapter
  // One*, *II* and *Chapter Three: The Road* under Research ▸ Locations, three
  // places that do not exist, each noted *1 scene* in a format that has none.
  // An instructional book escaped it only because its menu has no Locations
  // folder at all, which is the absence doing a job it was never asked to do.
  // So prose files none, and the dialog's own checkbox stays absent for the
  // same reason rather than defaulting to true over a gate that is not there.
  const locationsFolder = isProseFormat(format)
    ? undefined
    : base.researchCategories.find((category) => category.systemKey === 'locations');
  const locationKeys = initialOrderKeys(Math.max(1, script.locations.length));
  const research: ResearchItem[] =
    options.keepLocations === false || !locationsFolder
      ? []
      : script.locations.map((location, index) =>
          researchItemSchema.parse({
            id: newId<ResearchItemId>(),
            projectId,
            categoryId: locationsFolder.id,
            title: location.name,
            body:
              `${location.scenes} ${location.scenes === 1 ? 'scene' : 'scenes'}` +
              (location.where === 'unknown' ? '.' : `, ${location.where}.`),
            usage: 'used',
            usedConfirmed: false,
            orderKey: locationKeys[index] ?? orderKeyBetween(null, null),
            origin: 'import',
            createdAt: timestamp,
            updatedAt: timestamp,
          }),
        );

  // ------------------------------------------------------- the footnotes
  //
  // A Word footnote is one line of text, its parts run together (addendum 43
  // §9). A note in Chicago's form is read into its parts, its page kept on the
  // citation, and the short notes and Ibid.s after it cite the same source
  // (§20); a note that is not read is a source kept as written and flagged for
  // the writer to separate. Each place cited is a citation, under the key its
  // token already carries in the text.
  const read = readNotes(format === 'instructional' ? (script.notes ?? []) : []);
  const sources = read.sources.map((one) =>
    referenceSchema.parse({
      id: newId<ReferenceId>(),
      projectId,
      type: 'other',
      ...(one.source ?? {}),
      asWritten: one.asWritten,
      tags: ['From Word'],
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
  );
  const citations: Citation[] = read.cited.map((one) =>
    citationSchema.parse({
      id: newId<CitationId>(),
      projectId,
      referenceId: (sources[one.source] as Reference).id,
      key: one.key,
      locatorKind: one.locatorKind,
      locator: one.locator.slice(0, 120),
      createdAt: timestamp,
      updatedAt: timestamp,
    }),
  );

  const file: ProjectFile = {
    ...base,
    references: sources,
    citations,
    project: { ...base.project, author, notes: noteFor(script), updatedAt: timestamp },
    // The scene the project was created with is replaced: an import brings
    // its own, and an empty "Opening Scene" ahead of page one is litter.
    units: units.length > 0 ? units : base.units,
    beats: beats.length > 0 ? beats : base.beats,
    markers: units.length > 0 ? markers : base.markers,
    assets: [...base.assets, ...assets],
    characters,
    researchItems: [...base.researchItems, ...research],
  };

  return {
    file,
    scenes: units.length,
    beats: beats.length,
    characters: characters.length,
    locations: research.length,
    words,
  };
};

/**
 * A chapter marker's title from an imported heading. The number is derived
 * from where the chapter falls (addendum 02 §12a), so "Chapter 3" on its
 * own carries no title, and "Chapter 3: The Road" carries *The Road*.
 */
export const chapterName = (heading: string): string => {
  const trimmed = heading.trim();
  // A label that is only a number — *3*, *II*, *Seven* — names nothing: the
  // number is derived from where the chapter falls (addendum 02 §12a), so
  // the title is empty and the leaf prints the number it works out.
  if (BARE_LABEL.test(trimmed)) return '';
  const head = CHAPTER_HEAD.exec(trimmed);
  if (!head) return trimmed;
  return trimmed
    .slice(head[0].length)
    .replace(/^\s*[:.\-—–]?\s*/, '')
    .trim();
};

const SOURCE_NAMES: Record<ImportedScript['source'], string> = {
  fdx: 'a Final Draft document',
  pdf: 'a PDF',
  text: 'plain text',
  docx: 'a Word document',
};

const noteFor = (script: ImportedScript): string => {
  const from = SOURCE_NAMES[script.source] ?? 'a file';
  const lines = [`Imported from ${from}.`];
  if (script.warnings.length > 0) lines.push('', ...script.warnings.map((warning) => `— ${warning}`));
  return lines.join('\n');
};
