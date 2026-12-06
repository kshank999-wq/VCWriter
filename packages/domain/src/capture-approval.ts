import { nowIso } from './entities/common.js';
import { tx } from './say.js';
import { captureKeyName, captureVocabulary } from './capture-vocabulary.js';
import { ref, type StoryEntityRef } from './entities/links.js';
import {
  addBeat,
  addCharacter,
  addResearchCategory,
  addResearchItem,
  linkEntities,
  DomainError,
} from './mutations.js';
import { researchCategoriesInOrder } from './selectors.js';
import { addResearchRow, outlinesOf } from './outline.js';
import { addBlock, addChild, boardsOf } from './sculptor.js';
import { knowsCharacter } from './characters.js';
import {
  CAPTURE_CATEGORIES,
  CAPTURE_CATEGORY_NAMES,
  type CaptureCategory,
  type CaptureItem,
} from './entities/capture.js';
import type { ProjectFile } from './project-file.js';
import type { ProjectFormat } from './entities/project.js';
import type {
  BoardId,
  CharacterId,
  OutlineId,
  OutlineItemId,
  ResearchCategoryId,
  SculptorNodeId,
  StructuralUnitId,
} from './ids.js';

/**
 * Turning captured material into project data (spec §9, §11).
 *
 * The rule that shapes this file: AI classification proposes, the writer
 * decides. Nothing here runs automatically — a capture becomes canonical only
 * when a person approves it, and the raw text is never cleared, so a wrong
 * approval can always be read back and redone.
 */

export type ApprovalDecision =
  | { kind: 'research'; categoryId: ResearchCategoryId; title?: string; body?: string }
  /**
   * Into a folder named after the note's category — *Section*, *Subsection* —
   * made at the top of Research the first time one is needed (from Ken: *when
   * you pick the category in the app… there needs to be those divisions*).
   */
  | { kind: 'research_folder'; name: string; title?: string; body?: string }
  | { kind: 'beat'; unitId: StructuralUnitId; title?: string }
  /** A new person in the cast. */
  | { kind: 'character'; name?: string }
  /**
   * A note **about** somebody already in the cast (addendum 09 §4).
   *
   * Deliberately not the same decision as `character`, which makes one. A
   * writer dragging a mobile note onto Mara wants it filed against Mara, and a
   * second Mara is the one outcome that would be worse than doing nothing.
   *
   * What it becomes is a research note linked to them, which is where notes
   * about people already live — and not a characterization item, since whether
   * a thought about somebody *is* characterization is the Character Creator's
   * question and the writer's to answer (addendum 09 §3.2).
   */
  | { kind: 'about_character'; characterId: CharacterId; title?: string; body?: string }
  /**
   * Into the Outliner, at a place the writer chose (addendum 09 §15, from Ken:
   * *move them to outliners and Sculptor… you'd have to have the sculptor or
   * the outliner up and be able to drag it into a specific place*).
   *
   * **It files the note and then puts a row that references it**, which is two
   * things in one act for `captureFromScript`'s reason: something born on deck
   * in the room the writer is looking at is the one confusing outcome. The row
   * is a **reference** rather than a copy, which is `addResearchRow`'s own rule
   * (addendum 06 §5) — so the note is on the shelf and in the plan, once, and
   * editing it in either place is editing the note.
   */
  | {
      kind: 'outline';
      outlineId: OutlineId;
      parentId?: OutlineItemId | null;
      afterId?: OutlineItemId | null;
      beforeId?: OutlineItemId | null;
      /** Where the note is filed on the way past. Defaults to what it reads as. */
      categoryId?: ResearchCategoryId;
      title?: string;
      body?: string;
    }
  /**
   * Onto the Story Sculptor's board.
   *
   * **A card carries the words rather than a reference**, which is not an
   * inconsistency with the outline above but the board's own rule (addendum 03
   * §2): a board is a picture of possibilities, and a card is a claim somebody
   * made on it. The note is still filed, so nothing is lost if the card goes.
   */
  | {
      kind: 'board';
      boardId: BoardId;
      /** The card it hangs off, or null for a block of its own in the spine. */
      parentId?: SculptorNodeId | null;
      categoryId?: ResearchCategoryId;
      title?: string;
      body?: string;
    };

export interface RoutingSuggestion {
  decision: ApprovalDecision | null;
  /** What the interface should say about how sure this is. */
  confidence: number;
  reason: string;
}

const firstLine = (text: string): string => {
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > 80 ? `${line.slice(0, 77)}…` : line;
};

/** A short title derived from the capture, when the writer does not supply one. */
export const captureTitle = (capture: CaptureItem): string => {
  // The title the writer gave it in VC Writer Notes, first (from Ken: *if you
  // look at the app, there is a title… I can't find that anywhere*). It used to
  // be skipped, so every note came in named after its first line.
  const titled = capture.subjectName?.trim();
  if (titled && titled.length > 0) return titled;
  const named = capture.inference?.entityName?.trim();
  if (named && named.length > 0) return named;
  const line = firstLine(capture.rawText);
  return line.length > 0 ? line : 'Untitled capture';
};

/** The title an earlier build gave a note: its first line, ignoring the title it had. */
const oldCaptureTitle = (capture: CaptureItem): string => {
  const named = capture.inference?.entityName?.trim();
  if (named && named.length > 0) return named;
  const line = firstLine(capture.rawText);
  return line.length > 0 ? line : 'Untitled capture';
};

/**
 * Notes already brought in from the phone under their first line, given the
 * title they had in VC Writer Notes, their category and the day they were
 * caught. Only a note still carrying the old derived title is renamed, so a
 * title the writer changed at the desk stays theirs. Returns the file
 * unchanged when there is nothing to repair.
 */
export const repairCaptureTitles = (file: ProjectFile, captures: readonly CaptureItem[]): ProjectFile => {
  const byItem = new Map<string, CaptureItem>();
  for (const capture of captures) {
    const target = capture.resultRef;
    if (target && target.type === 'research_item') byItem.set(target.id as string, capture);
  }
  if (byItem.size === 0) return file;
  let changed = false;
  const researchItems = file.researchItems.map((item) => {
    const capture = byItem.get(item.id as string);
    if (!capture) return item;
    const patch: Partial<typeof item> = {};
    const titled = capture.subjectName?.trim();
    if (titled && item.title !== titled && item.title === oldCaptureTitle(capture)) patch.title = titled;
    if (!item.captureCategory && capture.category) patch.captureCategory = capture.category;
    if (!item.capturedAt && capture.capturedAt) patch.capturedAt = capture.capturedAt;
    if (Object.keys(patch).length === 0) return item;
    changed = true;
    return { ...item, ...patch };
  });
  return changed ? { ...file, researchItems } : file;
};

/**
 * The research folder a spoken category ordinarily reads as.
 *
 * Keyed by string since the vocabulary became the project's (addendum 09 §10):
 * a word this build has not heard of simply has no folder, which is what the
 * `if (!folder) return null` below already meant — no suggestion, and the
 * writer places it. **The structural two deliberately have none**: a note said
 * against a scene or a chapter is about the manuscript, and the one thing this
 * module may never do is file into it. **`scene` is the same answer** — it is
 * offered where the format has not taken the word, and it means the same kind
 * of thing the unit does.
 */
const FOLDER_FOR: Record<string, string | undefined> = {
  character: 'characters',
  plot_point: 'plot_points',
  idea: 'ideas',
  theme: 'themes',
  setting: 'locations',
  research: 'notes',
  // `arc` has no folder of its own and is not getting one: an arc note with
  // nobody named is a general thought, and Ideas is where those go.
  arc: 'ideas',
  /**
   * A remembered line is an observation, and Notes is where an observation
   * goes. **Deliberately not Characters even where a name was said**: a note
   * filed under somebody is a claim about them, and a line half-heard on a
   * walk is not one yet — the desktop places it, which is the whole rule.
   */
  dialogue: 'notes',
};

// ------------------------------------------------- the groups they spoke (§12)

/** Two spellings of one folder name. Speech is loose, so matching is. */
const plainly = (name: string): string =>
  name.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ');

/**
 * The folder of that name already sitting under `parentId`, or undefined.
 *
 * The **living** categories only, so a folder in the graveyard does not make a
 * spoken group look placed — addendum 24 §5l's edge, where a reading over the
 * writer's own records asks the module's one function.
 */
const childNamed = (file: ProjectFile, parentId: ResearchCategoryId, name: string) =>
  researchCategoriesInOrder(file).find(
    (one) => (one.parentId ?? null) === parentId && plainly(one.name) === plainly(name),
  );

/**
 * The folder a note is filed in when the writer named none.
 *
 * **One reading**, asked by every act that has to file a note on its way
 * somewhere else — the two plans below, and anything built after them. It
 * prefers what the writer chose, then what the note's own category reads as,
 * then the general Notes shelf a book has, then **Ideas** — which is where a
 * general thought goes, and is `arc`'s own answer below — and only then
 * whatever folder there is. A note with nowhere to go is the one outcome that
 * loses somebody's words, and *Characters* is the wrong place to lose it: a
 * screenplay has no Notes shelf, so the first folder there is the cast.
 */
export const filingFolder = (
  file: ProjectFile,
  capture: CaptureItem,
  chosen: ResearchCategoryId | null,
): ResearchCategoryId | null => {
  const folders = researchCategoriesInOrder(file);
  if (chosen && folders.some((one) => one.id === chosen)) return chosen;
  const key = capture.category ? FOLDER_FOR[capture.category] : undefined;
  const byCategory = key ? folders.find((one) => one.systemKey === key) : undefined;
  const general =
    folders.find((one) => one.systemKey === 'notes') ?? folders.find((one) => one.systemKey === 'ideas');
  return (byCategory ?? general ?? folders[0])?.id ?? null;
};

/** The folder a spoken category reads as, which is where a group nests. */
const folderForCategory = (file: ProjectFile, category: string | null) => {
  const key = category ? FOLDER_FOR[category] : undefined;
  return key ? researchCategoriesInOrder(file).find((one) => one.systemKey === key) : undefined;
};

/**
 * What filing a whole spoken group would do, before it can be asked for
 * (§12) — `trackRemoval`'s shape: a refusal a writer can act on, or the
 * sentence that says what a press is about to change.
 *
 * **This is the one place the taxonomy grows**, and it grows at the desk by a
 * deliberate press. The phone said a word; nothing was made by saying it.
 */
export interface GroupOffer {
  /** Null where the press cannot be made; `why` says so. */
  parentId: ResearchCategoryId | null;
  /** The folder that already holds this group, where there is one. */
  existingId: ResearchCategoryId | null;
  count: number;
  /** What the button should say, or the reason there is no button. */
  why: string;
}

export const groupOffer = (
  file: ProjectFile,
  captures: readonly CaptureItem[],
  category: string | null,
  group: string,
): GroupOffer => {
  const waiting = captures.filter(
    (one) =>
      (one.status === 'pending' || one.status === 'needs_review') &&
      one.category === category &&
      plainly(one.subcategory ?? '') === plainly(group),
  );
  const folder = folderForCategory(file, category);
  if (!folder) {
    // The structural two have no folder on purpose: a note said against a scene
    // is about the manuscript, and this module may never file into it.
    return {
      parentId: null,
      existingId: null,
      count: waiting.length,
      why: tx('{category} notes have no folder — place these by hand', { category: tx(captureKeyName(category ?? '', null)) }),
    };
  }
  if (waiting.length === 0) {
    return { parentId: folder.id, existingId: null, count: 0, why: tx('Nothing waiting in that group') };
  }
  const existing = childNamed(file, folder.id, group);
  const one = waiting.length === 1;
  const vars = { count: waiting.length, group, folder: folder.name, existing: existing?.name ?? '' };
  return {
    parentId: folder.id,
    existingId: existing?.id ?? null,
    count: waiting.length,
    why: existing
      ? one
        ? tx('File 1 note into {existing}, under {folder}', vars)
        : tx('File {count} notes into {existing}, under {folder}', vars)
      : one
        ? tx('Make {group} under {folder} and file 1 note into it', vars)
        : tx('Make {group} under {folder} and file {count} notes into it', vars),
  };
};

/**
 * Make the folder a spoken group names, if it is not there already.
 *
 * Returns the file and the folder to file into, so the caller can then put each
 * note through `approveCapture` exactly as a single press does — **one act with
 * a destination and not a second kind of approval**, which is what keeps a
 * whole group and one note indistinguishable once they are filed.
 */
export const openGroupFolder = (
  file: ProjectFile,
  category: string | null,
  group: string,
): { file: ProjectFile; categoryId: ResearchCategoryId } => {
  const folder = folderForCategory(file, category);
  if (!folder) throw new DomainError(tx('There is nowhere to file that group'));
  const existing = childNamed(file, folder.id, group);
  if (existing) return { file, categoryId: existing.id };
  const made = addResearchCategory(file, { name: group.trim(), parentId: folder.id });
  return { file: made.file, categoryId: made.category.id };
};

/**
 * What the category the writer spoke reads as, if they spoke one.
 *
 * **Two of the five point at a person.** A Character or an Arc note that names
 * somebody already in the cast is about *them*, which is mechanical rather than
 * a guess — the name was said, and either it matches the cast list or it does
 * not. A Character note naming somebody new offers to make them; every other
 * case is a folder.
 */
const spokenSuggestion = (file: ProjectFile, capture: CaptureItem): RoutingSuggestion | null => {
  const category = capture.category;
  if (!category) return null;
  const name = capture.subjectName?.trim() ?? '';
  const said = capture.subcategory?.trim();

  if (name.length > 0 && (category === 'character' || category === 'arc')) {
    /**
     * **A group narrows a folder; it cannot narrow a person** (§12).
     *
     * Driving the walk found the one case where the two things a writer said
     * pull apart: *dictate group casting* and then *character, Tom*. The name
     * is the more specific of the two and it is what these branches are for —
     * a note about somebody goes to them, and a person nobody has recorded is
     * offered as one. So the person wins, and **the group is said in the
     * reason** rather than dropped where nobody can see it: a writer who hears
     * their own word back knows it was heard, and the drag is still there for
     * filing it the other way.
     */
    const aside = said ? ` · ${tx('you also said {group}, which does not narrow a person', { group: said })}` : '';
    const known = knowsCharacter(file, name);
    if (known) {
      return {
        decision: { kind: 'about_character', characterId: known.id },
        confidence: 1,
        reason: `${tx('You said {category} — {name}, who is already in the cast', {
          category: tx(captureKeyName(category, file.project.format as ProjectFormat)),
          name: known.name,
        })}${aside}`,
      };
    }
    if (category === 'character') {
      return {
        decision: { kind: 'character', name },
        confidence: 1,
        reason: `${tx('You said Character — {name}, who is not in the cast yet', { name })}${aside}`,
      };
    }
  }

  /**
   * **The format's own word**, which this function had been asking `null` for
   * since §10 widened the vocabulary — so a note said as *scene* read back as
   * *Scene or chapter* on a screenplay that has scenes. The project knows what
   * it is; nothing here had asked it.
   */
  const words = (one: string): string => captureKeyName(one, file.project.format as ProjectFormat);
  const said_ = (one: string): string => tx(words(one));

  /**
   * **A folder named like the note** (from Ken: *if the title is
   * characterization, then it should drop into that category*): the note's
   * title matched against every folder.
   */
  if (name) {
    const match = researchCategoriesInOrder(file).find((one) => plainly(one.name) === plainly(name));
    if (match) {
      return {
        decision: { kind: 'research', categoryId: match.id },
        confidence: 1,
        reason: tx('Its title matches the {folder} folder', { folder: match.name }),
      };
    }
  }

  const key = FOLDER_FOR[category];
  const folder = key
    ? researchCategoriesInOrder(file).find((candidate) => candidate.systemKey === key)
    : undefined;

  /**
   * **The category's own division** where it has no folder of its own here:
   * *Section*, *Subsection*, a theme in a project without a Themes shelf. A
   * folder of that name is used if there is one, and made the first time a note
   * goes in.
   */
  if (!folder) {
    const divisionName = words(category);
    const existing = researchCategoriesInOrder(file).find((one) => plainly(one.name) === plainly(divisionName));
    return existing
      ? { decision: { kind: 'research', categoryId: existing.id }, confidence: 1, reason: tx('You said {category}', { category: tx(divisionName) }) }
      : {
          decision: { kind: 'research_folder', name: divisionName },
          confidence: 1,
          reason: tx('You said {category} — a {folder} folder is made for it', { category: tx(divisionName), folder: divisionName }),
        };
  }

  /**
   * A group the writer said on the phone (§12), which narrows the folder
   * without replacing it. **It routes there only if the folder is already
   * there**: making one is an act somebody presses, not something a suggestion
   * does behind them — so where it is absent the note goes to the category's
   * own folder and the reason says the word, which is how a writer knows it was
   * not lost.
   */
  const group = said;
  if (group) {
    const under = childNamed(file, folder.id, group);
    return under
      ? {
          decision: { kind: 'research', categoryId: under.id },
          confidence: 1,
          reason: tx('You said {category}, {group} — which is already under {folder}', { category: said_(category), group, folder: folder.name }),
        }
      : {
          decision: { kind: 'research', categoryId: folder.id },
          confidence: 1,
          reason: tx('You said {category}, {group} — no {group} folder yet', { category: said_(category), group }),
        };
  }

  return {
    decision: { kind: 'research', categoryId: folder.id },
    confidence: 1,
    reason:
      category === 'arc'
        ? tx('An arc note with nobody named — Ideas until you say otherwise')
        : tx('You said {category}', { category: said_(category) }),
  };
};

/**
 * Where this capture probably belongs. Only a proposal: the caller shows it,
 * the writer confirms or changes it.
 */
export const suggestRouting = (file: ProjectFile, capture: CaptureItem): RoutingSuggestion => {
  const inference = capture.inference;
  const categories = researchCategoriesInOrder(file);

  // A destination the writer chose on the capture device is a decision, not a
  // guess. It outranks whatever the classifier proposed.
  const requested = capture.requestedRouting;
  if (requested) {
    if (requested.kind === 'character') {
      return {
        decision: { kind: 'character', name: inference?.entityName ?? captureTitle(capture) },
        confidence: 1,
        reason: tx('You chose Characters when you captured this'),
      };
    }
    if (requested.kind === 'research') {
      const category = requested.categoryKey
        ? categories.find((candidate) => candidate.systemKey === requested.categoryKey)
        : undefined;
      if (category) {
        return {
          decision: { kind: 'research', categoryId: category.id },
          confidence: 1,
          reason: tx('You chose {folder} when you captured this', { folder: category.name }),
        };
      }
    }
  }

  // What the writer said out loud on the phone. Below a destination they
  // actually chose, above anything a classifier guessed — it is testimony, and
  // the whole of §2 is that it says *what kind of thought this is* rather than
  // where it goes, so what follows is the ordinary reading of each kind and
  // never more than a proposal.
  const spoken = spokenSuggestion(file, capture);
  if (spoken) return spoken;

  if (inference?.categoryKey === 'characters') {
    return {
      decision: { kind: 'character', name: inference.entityName ?? captureTitle(capture) },
      confidence: inference.confidence,
      reason: inference.entityName
        ? tx('Named a character: {name}', { name: inference.entityName })
        : tx('Routed to Characters'),
    };
  }

  if (inference?.categoryKey) {
    const category = categories.find((candidate) => candidate.systemKey === inference.categoryKey);
    if (category) {
      return {
        decision: { kind: 'research', categoryId: category.id },
        confidence: inference.confidence,
        reason: tx('Routed to {folder}', { folder: category.name }),
      };
    }
  }

  const ideas = categories.find((category) => category.systemKey === 'ideas') ?? categories[0];
  return {
    decision: ideas ? { kind: 'research', categoryId: ideas.id } : null,
    confidence: inference?.confidence ?? 0,
    reason: ideas ? tx('No category identified — defaulting to {folder}', { folder: ideas.name }) : tx('No research categories yet'),
  };
};

/** Captures the writer should look at before anything is created from them. */
export const needsReview = (capture: CaptureItem, confidenceFloor = 0.7): boolean =>
  capture.status === 'needs_review' ||
  (capture.status === 'pending' && (capture.inference?.confidence ?? 0) < confidenceFloor);

export interface ApprovalResult {
  file: ProjectFile;
  capture: CaptureItem;
  resultRef: StoryEntityRef;
}

/**
 * Create the project entity a capture becomes, and mark the capture approved.
 * The capture row keeps its raw text and audio reference either way.
 */
export const approveCapture = (
  file: ProjectFile,
  capture: CaptureItem,
  decision: ApprovalDecision,
): ApprovalResult => {
  if (capture.status === 'approved') {
    throw new DomainError(tx('This capture has already been approved'));
  }

  const reviewedAt = nowIso();
  let next = file;
  let resultRef: StoryEntityRef;

  const fromPhone = { origin: 'mobile_capture' as const, captureCategory: capture.category ?? null, capturedAt: capture.capturedAt ?? null };

  if (decision.kind === 'research_folder') {
    const wanted = decision.name.trim() || 'Notes';
    let folder = researchCategoriesInOrder(file).find((one) => plainly(one.name) === plainly(wanted));
    let base = file;
    if (!folder) {
      const made = addResearchCategory(file, { name: wanted });
      base = made.file;
      folder = made.category;
    }
    next = addResearchItem(base, {
      categoryId: folder.id,
      title: decision.title ?? captureTitle(capture),
      body: decision.body ?? capture.rawText,
      ...fromPhone,
    });
    const created = next.researchItems[next.researchItems.length - 1];
    if (!created) throw new DomainError(tx('The research note could not be created'));
    resultRef = ref('research_item', created.id);
  } else if (decision.kind === 'research') {
    next = addResearchItem(file, {
      categoryId: decision.categoryId,
      title: decision.title ?? captureTitle(capture),
      // **The writer's words where they changed them, the phone's where they
      // did not.** The note itself is never rewritten — `raw_text` is the
      // recovery record (§9) — so this is the difference between correcting
      // what goes into the project and editing the testimony behind it.
      body: decision.body ?? capture.rawText,
      ...fromPhone,
    });
    const created = next.researchItems[next.researchItems.length - 1];
    if (!created) throw new DomainError(tx('The research note could not be created'));
    resultRef = ref('research_item', created.id);
  } else if (decision.kind === 'beat') {
    const added = addBeat(file, {
      unitId: decision.unitId,
      title: decision.title ?? captureTitle(capture),
      summary: capture.rawText,
    });
    next = added.file;
    resultRef = ref('beat', added.beat.id);
  } else if (decision.kind === 'about_character') {
    const person = file.characters.find((one) => (one.id as string) === (decision.characterId as string));
    if (!person) throw new DomainError(tx('That character is not in the project'));

    // Filed where notes about people already live, and linked to them, so it
    // turns up in their Related Elements without the Creator being involved.
    const folder =
      researchCategoriesInOrder(file).find((category) => category.systemKey === 'characters') ??
      researchCategoriesInOrder(file)[0];
    if (!folder) throw new DomainError(tx('There is nowhere to file this note'));

    next = addResearchItem(file, {
      categoryId: folder.id,
      title: decision.title ?? captureTitle(capture),
      body: decision.body ?? capture.rawText,
      ...fromPhone,
    });
    const created = next.researchItems[next.researchItems.length - 1];
    if (!created) throw new DomainError(tx('The research note could not be created'));
    next = linkEntities(next, { from: ref('research_item', created.id), to: ref('character', person.id) });
    resultRef = ref('research_item', created.id);
  } else if (decision.kind === 'outline' || decision.kind === 'board') {
    /**
     * Into a plan, which is **two things in one act**.
     *
     * The note is filed first — it is a thought somebody had, and it belongs on
     * the shelf whatever happens to the plan — and then it is placed. If the
     * placing fails there is nothing to show for it, so **nothing is kept**:
     * `captureFromScript`'s rule, since a note filed into a folder while the
     * writer was watching a board is the one confusing outcome.
     */
    const folder = filingFolder(file, capture, decision.categoryId ?? null);
    if (!folder) throw new DomainError(tx('There is nowhere to file this note'));

    next = addResearchItem(file, {
      categoryId: folder,
      title: decision.title ?? captureTitle(capture),
      body: decision.body ?? capture.rawText,
      ...fromPhone,
    });
    const item = next.researchItems[next.researchItems.length - 1];
    if (!item) throw new DomainError(tx('The research note could not be created'));

    if (decision.kind === 'outline') {
      // A **reference**, never a copy (addendum 06 §5): the row reads the note's
      // name through to the shelf, so renaming it renames both.
      const put = addResearchRow(next, decision.outlineId, item.id, {
        parentId: decision.parentId ?? null,
        afterId: decision.afterId ?? null,
        beforeId: decision.beforeId ?? null,
      });
      if (!put.itemId) throw new DomainError(tx('That note could not be placed in the outline'));
      next = put.file;
    } else {
      // The board holds no reference, so a card carries the words (addendum 03
      // §2). The note is still on the shelf, so nothing is lost if the card is.
      const made =
        decision.parentId
          ? addChild(next, decision.boardId, decision.parentId, { title: item.title })
          : addBlock(next, decision.boardId, { title: item.title });
      if (!made.nodeId) throw new DomainError(tx('That note could not be placed on the board'));
      next = made.file;
    }

    resultRef = ref('research_item', item.id);
  } else {
    next = addCharacter(file, {
      name: decision.name ?? captureTitle(capture),
      description: capture.rawText,
    });
    const created = next.characters[next.characters.length - 1];
    if (!created) throw new DomainError(tx('The character could not be created'));
    resultRef = ref('character', created.id);
  }

  return {
    file: next,
    // Which project it went into names its archive folder (addendum 27 §29).
    capture: { ...capture, status: 'approved', reviewedAt, resultRef, filedInto: file.project.title },
    resultRef,
  };
};

/**
 * What dropping a note into a plan would do, said before it can be asked for.
 *
 * `trackRemoval`'s shape: the sentence or the refusal, in one place, so the
 * shelf, the right-click menu and the drop cannot promise different things.
 * The refusal is the useful half — a room with no board or no outline yet is
 * the commonest reason a drag does nothing, and *nothing happened* is the one
 * answer a writer cannot act on.
 */
export interface NoteOffer {
  can: boolean;
  /** What the control should be called. */
  act: string;
  /** What a press or a drop would do, or why it cannot. */
  says: string;
}

export const noteOffer = (
  file: ProjectFile,
  capture: CaptureItem,
  into: 'outline' | 'board',
): NoteOffer => {
  const name = captureTitle(capture);
  const folder = filingFolder(file, capture, null);
  if (!folder) {
    return { can: false, act: tx('File it'), says: tx('There is nowhere to file this note yet.') };
  }
  const where = researchCategoriesInOrder(file).find((one) => one.id === folder);
  if (into === 'outline') {
    const outline = outlinesOf(file)[0];
    return outline
      ? {
          can: true,
          act: tx('To the Outliner'),
          says: tx('“{name}” is filed under {folder} and a row that reads it joins the outline.', { name, folder: where?.name ?? tx('Notes') }),
        }
      : { can: false, act: tx('To the Outliner'), says: tx('There is no outline yet to put it in.') };
  }
  const board = boardsOf(file)[0];
  return board
    ? {
        can: true,
        act: tx('To the Story Sculptor'),
        says: tx('“{name}” is filed under {folder} and a card carrying its words joins the board.', { name, folder: where?.name ?? tx('Notes') }),
      }
    : { can: false, act: tx('To the Story Sculptor'), says: tx('There is no board yet to put it on.') };
};

/** Rejection keeps the capture and its raw text; only its status changes. */
export const rejectCapture = (capture: CaptureItem): CaptureItem => ({
  ...capture,
  status: 'rejected',
  reviewedAt: nowIso(),
});

/** Send an uncertain capture back to the queue for a decision later. */
export const deferCapture = (capture: CaptureItem): CaptureItem => ({
  ...capture,
  status: 'needs_review',
});

// ------------------------------------------------- the Mobile App inbox

/**
 * One group of the desktop Mobile App inbox (addendum 09 §4, stage 1).
 *
 * The five categories in the order the app offers them, plus whatever named no
 * category — old captures, and anything typed rather than spoken. **The last
 * group is never hidden**: an inbox that quietly dropped notes it could not
 * file would be an inbox nobody can trust.
 */
export interface InboxGroup {
  category: string | null;
  name: string;
  captures: CaptureItem[];
  /**
   * The same notes divided by the group they were said under (§12).
   *
   * **Empty where there is nothing to divide by**, which is the glossary
   * letters' rule (addendum 20 §17a): a single heading reading *No group* over
   * everything in a category is a division that divides nothing. `captures`
   * above stays the whole category either way, so a surface that has never
   * heard of groups reads exactly as it did.
   */
  under: InboxSubgroup[];
}

/** One spoken group within a category's notes. */
export interface InboxSubgroup {
  /** Null for the notes said under no group, which sort last. */
  group: string | null;
  name: string;
  captures: CaptureItem[];
}

/**
 * The project's captures, grouped by what the writer said they were, newest
 * first inside each group.
 *
 * Approved and rejected captures are left out: this is the tray of what is
 * still waiting to be placed, and a decision already made is not waiting. The
 * rows themselves are never deleted, so nothing here is destructive.
 */
export const inboxGroups = (
  captures: readonly CaptureItem[],
  /**
   * The project's format, where the caller knows it, so the structural groups
   * are named in its own words — *Scene* on a screenplay, *Chapter* in a novel.
   * Without one they are named loosely rather than not at all.
   */
  format: ProjectFormat | null = null,
): InboxGroup[] => {
  const waiting = [...captures]
    .filter((one) => one.status === 'pending' || one.status === 'needs_review')
    .sort((a, b) => (a.capturedAt < b.capturedAt ? 1 : -1));

  /**
   * **Grouped by what is there rather than by a list written here** (addendum
   * 09 §10). The five were an enum and this reading walked them; the
   * vocabulary is the project's now, so a list in this file would be a second
   * one — and a note captured under a word it did not have would have fallen
   * through both the walk and the `=== null` at the end, which is the one
   * thing the comment above says cannot happen.
   */
  const order = format ? captureVocabulary(format).map((one) => one.key) : [...CAPTURE_CATEGORIES];
  const seen = [...new Set(waiting.map((one) => one.category).filter((one): one is string => one !== null))];
  const known = order.filter((key) => seen.includes(key));
  const rest = seen.filter((key) => !order.includes(key as never)).sort();

  const groups: InboxGroup[] = [...known, ...rest]
    .map((key) => {
      const captures = waiting.filter((one) => one.category === key);
      return { category: key, name: captureKeyName(key, format), captures, under: divide(captures) };
    })
    .filter((group) => group.captures.length > 0);

  const uncategorised = waiting.filter((one) => one.category === null);
  if (uncategorised.length > 0) {
    groups.push({
      category: null,
      name: tx('No category'),
      captures: uncategorised,
      under: divide(uncategorised),
    });
  }
  return groups;
};

/**
 * One category's notes by the group they were said under.
 *
 * **In the order the notes themselves are in**, which this list has kept newest
 * first since it was built — so the group somebody was last talking about heads
 * the category, which is also the one they came to the desk about. Writing
 * *first said first* here would have been a second ordering inside a list that
 * already has one, and the test caught it.
 *
 * **Nothing at all where no note names one** — see `InboxGroup.under`. One
 * spelling wins per group for `groupsSaid`' reason on the phone: the desk
 * should not draw two headings out of *marketing* and *Marketing*.
 */
const divide = (captures: readonly CaptureItem[]): InboxSubgroup[] => {
  const named: { name: string; captures: CaptureItem[] }[] = [];
  const loose: CaptureItem[] = [];
  for (const one of captures) {
    const group = one.subcategory?.trim();
    if (!group) {
      loose.push(one);
      continue;
    }
    const found = named.find((candidate) => plainly(candidate.name) === plainly(group));
    if (found) found.captures.push(one);
    else named.push({ name: group, captures: [one] });
  }
  if (named.length === 0) return [];
  const out: InboxSubgroup[] = named.map((one) => ({
    group: one.name,
    name: one.name,
    captures: one.captures,
  }));
  // Last, because a note nobody grouped has no place among the ones somebody
  // did — `arcBoard`'s split, and the graveyard's orphans.
  if (loose.length > 0) out.push({ group: null, name: tx('No group'), captures: loose });
  return out;
};
