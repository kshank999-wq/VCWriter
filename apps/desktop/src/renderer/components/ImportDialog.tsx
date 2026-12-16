import { tr } from '../i18n/rich';
import { N_, t } from '../i18n';
import { useMemo, useRef, useState } from 'react';
import {
  ALL_CHAPTER_MARKS,
  appendImportedEpisode,
  appendImportedStory,
  buildProjectFromImport,
  CHAPTER_MARKS,
  defaultMarkerKind,
  defaultSplit,
  marksForKind,
  splitForKind,
  describeMarks,
  docxToImport,
  ensureFirstEpisode,
  formatForKind,
  isCollection,
  isProseFormat,
  landsInLayout,
  nameProject,
  nounsFor,
  readDocx,
  readFinalDraft,
  readLaidOutLines,
  storyHeadings,
  textToProse,
  type ChapterMarks,
  type DocxDocument,
  type ImportKind,
  type PassageSplit,
  type ImportedCharacter,
  type ImportedLocation,
  type ImportedScene,
  type ImportedScript,
  type ProjectFile,
  type ProjectFormat,
  formatName,
} from '@vcwriter/domain';
import { useModal } from '../use-modal';
import { late } from '../late-module';
import { readDocxParts } from '../read-docx';
import { bareName, countOf, shifted } from '../read-import';

/**
 * Importing somebody else's script (addendum 02 §18).
 *
 * The dialog reads the file, then **shows what it found before it makes
 * anything**: how many scenes, who is in it and how much each of them
 * speaks, where it happens, and whatever the reader was unsure of. An
 * importer that goes straight to a finished project asks the writer to
 * audit a hundred pages to find out whether it worked.
 *
 * Three readers behind it. A Final Draft document says what every line is, so
 * nothing is guessed. A PDF says only where each line sits — which in a
 * screenplay is very nearly as good, because the format is the indentation —
 * and anything it had to work out from shape is counted and said. A Word
 * document (addendum 21) is read by its headings for a book and by its
 * indents for a script, so what it is read *as* follows the format chosen
 * here — the document is kept and read again when the format changes.
 *
 * **Several files at once** (addendum 22 §4a): a series or a collection is
 * made of parts that arrive as separate documents, so on those two formats
 * the first file makes the project and each file after it is appended as
 * the next episode or story, on a page of its own, in the order listed —
 * which is the order chosen, or the order the arrows put them in. On any
 * other format a project is one document, and the rest are said to be left
 * out rather than silently dropped.
 */

interface ImportDialogProps {
  open: boolean;
  /**
   * What is being imported, chosen before the file (addendum 33). It decides
   * the title, which files are offered, which format is made and which
   * controls there are — so a writer bringing in a novel never meets a screen
   * about screenplays, and the format select that used to decide it is absent
   * on every kind that already said.
   */
  kind: ImportKind;
  /**
   * The project that is open, where there is one. It is what *More stories*
   * and *More episodes* add to, and what the **next round** of an import adds
   * to once the first has landed (addendum 33 §10).
   */
  file: ProjectFile | null;
  /**
   * **What this run has already brought in** (addendum 33 §10). It is held by
   * the workspace rather than here because the first landing turns a window
   * with no project into one with a project — two different trees, so this
   * component is unmounted and built again between the rounds, and state kept
   * here would be the thing a writer loses exactly when they press *Import
   * another*.
   */
  landed: { file: ProjectFile; names: string[] } | null;
  onClose(): void;
  /** A project arriving: it is made in a file of its own (addendum 33 §10). */
  onImported(file: ProjectFile, names: string[]): void;
  /** A story or an episode added to the end of the project that is open. */
  onAdded(file: ProjectFile, names: string[]): void;
}

/** A file as read: once, as a script; or a Word document, read for whichever format is chosen. */
type Source =
  | { kind: 'script'; script: ImportedScript }
  | { kind: 'word'; doc: DocxDocument; title: string }
  /** Plain text, kept as text so it can be read again when the marks change. */
  | { kind: 'text'; text: string; title: string };

interface Part {
  name: string;
  source: Source;
}

type Stage =
  | { kind: 'waiting' }
  | { kind: 'reading'; count: number }
  | { kind: 'read'; parts: Part[]; failed: string[] }
  | { kind: 'failed'; message: string };

/** Which four a script may come in as; the names are the program's (addendum 35 §1). */
const FORMATS: ReadonlyArray<ProjectFormat> = [
  'screenplay',
  'series',
  'stage_play',
  'short_form',
];

/** Only a Word document can come in as a book: a PDF's lines say where, not what. */
/** And which three a book may. */
const PROSE_FORMATS: ReadonlyArray<ProjectFormat> = [
  'novel',
  'short_story',
  'instructional',
];

/**
 * What a part reads as, for the format it is going into and the marks that
 * are on. **Re-read rather than counted**: turning a mark off and watching
 * the chapter figure move is the document answering, where an estimate would
 * be this screen guessing about somebody else's manuscript.
 */
const scriptOf = (part: Part, format: ProjectFormat, marks: ChapterMarks): ImportedScript => {
  if (part.source.kind === 'script') return part.source.script;
  if (part.source.kind === 'text') return textToProse(part.source.text, { title: part.source.title, marks });
  return docxToImport(part.source.doc, format, { title: part.source.title, marks });
};

/**
 * A file read for the kind being imported.
 *
 * **The kind decides what may be read, and the reader says so rather than
 * only the picker.** `accept` is a filter the file dialog applies and a
 * renamed file walks straight past, so a plain-text file offered as a script
 * has to be refused here — a `.txt` has no indents to read a screenplay's
 * format out of, and reading one as prose because it is prose-shaped would be
 * the dialog deciding what the writer came to import.
 */
const readPart = async (chosen: File, prose: boolean): Promise<Part> => {
  if (prose) {
    if (/\.(txt|md|markdown|text)$/i.test(chosen.name)) {
      return { name: chosen.name, source: { kind: 'text', text: await chosen.text(), title: bareName(chosen.name) } };
    }
    if (/\.docx$/i.test(chosen.name)) {
      const doc = readDocx(await readDocxParts(await chosen.arrayBuffer()));
      return { name: chosen.name, source: { kind: 'word', doc, title: bareName(chosen.name) } };
    }
    throw new Error('That is not a Word document or a text file. Those are the two this reads.');
  }
  if (/\.fdx$/i.test(chosen.name)) {
    return { name: chosen.name, source: { kind: 'script', script: readFinalDraft(await chosen.text()) } };
  }
  if (/\.docx$/i.test(chosen.name)) {
    // Unzipped by the host, read by the domain (addendum 21 §2).
    const doc = readDocx(await readDocxParts(await chosen.arrayBuffer()));
    return { name: chosen.name, source: { kind: 'word', doc, title: bareName(chosen.name) } };
  }
  if (/\.pdf$/i.test(chosen.name)) {
    // Loaded only when a PDF is actually chosen (addendum 33 §9).
    const { readPdfLines } = await late(() => import('../read-pdf'));
    const { lines, title } = await readPdfLines(await chosen.arrayBuffer());
    return { name: chosen.name, source: { kind: 'script', script: readLaidOutLines(lines, { title: title || bareName(chosen.name) }) } };
  }
  throw new Error('That is not a Final Draft document, a Word document or a PDF. Those are the three this reads.');
};

/** A format that is made of parts, each of which may arrive as its own file. */
const takesSeveral = (format: ProjectFormat): boolean => format === 'series' || isCollection(format);

/**
 * How many parts the project holds now (addendum 33 §10) — a reading off the
 * markers, so it answers after each round without anything being counted up
 * here. A collection's stories and a series' episodes are both markers of
 * their format's own kind, which is what `defaultMarkerKind` says.
 */
const partsOfProject = (file: ProjectFile) =>
  file.markers.filter((marker) => marker.kind === defaultMarkerKind(file.project.format));

const countParts = (file: ProjectFile): number => partsOfProject(file).length;

/**
 * **What the ones that just arrived are called in the book** (addendum 33
 * §10). Read off the project rather than off the files, because the two can
 * differ and the writer is looking at the first: driving it, a document whose
 * own title made the story *The Harbour* was announced as **ken-harbour**,
 * the name of the file it came out of, an inch from a rail that said
 * otherwise. The typed names stand in where a format has no divisions to read.
 */
const landedNames = (file: ProjectFile, count: number, fallback: readonly string[]): string[] => {
  const parts = partsOfProject(file);
  if (parts.length < count) return [...fallback];
  return parts.slice(parts.length - count).map((marker, at) => marker.title.trim() || fallback[at] || t('Untitled'));
};

/** What the kind is called at the top, and which files it will read. */
const WORDS: Record<string, { title: string; picker: string; accept: string; explain: string }> = {
  script: {
    picker: N_('Script file'),
    title: N_('Import a script'),
    accept: '.fdx,.docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    explain:
      N_('A Final Draft document (.fdx), a Word document (.docx) or a PDF. Final Draft says what every line is, so nothing is guessed. A Word document is read by its indents and a PDF by where each line sits on the page — which is what a screenplay’s format actually is — and anything worked out that way is marked. Choose several to bring in a series one episode after another.'),
  },
  novel: {
    picker: N_('Manuscript file'),
    title: N_('Import a novel'),
    accept: '.docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
    explain:
      N_('A Word document (.docx) or plain text, as one manuscript. A Word document keeps its formatting — the face and size each paragraph was set in. Once it is read you say where the chapters fall, before anything is made.'),
  },
  fictionary: {
    picker: N_('Fictionary manuscript'),
    title: N_('Import from Fictionary'),
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    explain:
      // From Ken, 16 December. Fictionary exports a Word file (profile menu ▸
      // Export Manuscript) divided as its own import asks: chapters opening on
      // *Chapter*, a Heading 1 or *Prologue*, scenes parted by a break line.
      N_('The Word file Fictionary exports (your profile menu ▸ Export Manuscript). It comes in as a novel divided into chapters where Fictionary divided it — at Chapter, a Heading 1 or Prologue — each chapter in one piece, with its scene breaks kept in the words for you to divide at. The notes Fictionary exports come in separately, through Import ▸ Notes.'),
  },
  instructional: {
    picker: N_('Book file'),
    title: N_('Import an instructional book'),
    accept: '.docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
    explain:
      N_('A Word document (.docx) or plain text. Its headings become sections, its pictures become figures, and the face and size each paragraph was set in are kept.'),
  },
  stories: {
    picker: N_('Story files'),
    title: N_('Add stories to the collection'),
    accept: '.docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
    explain:
      N_('One document per story, added after the last story already in this collection. Nothing already here is touched. Once they are read you put them in order and say where each story divides.'),
  },
  episodes: {
    picker: N_('Episode files'),
    title: N_('Add episodes to the series'),
    accept: '.fdx,.docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    explain:
      N_('One document per episode, added after the last episode already in this series. Nothing already here is touched. Each opens on a title page of its own, numbered after the ones already there.'),
  },
  collection: {
    picker: N_('Story files'),
    title: N_('Import a collection of short stories'),
    accept: '.docx,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain',
    explain:
      // Deliberately naming no unit: the figures and the sentence under the
      // marks both read the noun table, and a third word here would be a
      // third answer to what was found (addendum 16 §6c).
      N_('One document per story, chosen all at once or added a file at a time. Once they are read you put them in order and say where each story divides. Every story opens on a page of its own.'),
  },
};

/**
 * **Whether this import adds to the project that is open** (addendum 33 §10).
 *
 * *More stories* and *More episodes* were a second dialog of their own, which
 * read a document, listed what it found and had **none of the controls this
 * one grew** — no marks, no passage split, nothing to say where a story
 * divides. Two screens that import a story are two answers to what an import
 * is, and Ken asked for *the same formatting dialog box*. So there is one, and
 * the kind says where it lands.
 */
const addsToProject = (kind: ImportKind): boolean => kind === 'stories' || kind === 'episodes';

export function ImportDialog({ open, kind, file, landed, onClose, onImported, onAdded }: ImportDialogProps) {
  const dialog = useModal(open);
  const picker = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'waiting' });
  const adding = addsToProject(kind);
  const [format, setFormat] = useState<ProjectFormat>(
    () => (adding ? (file?.project.format ?? 'short_story') : (formatForKind(kind) ?? 'screenplay')),
  );

  // Which of the four signals divides the document (addendum 33), and how
  // much of a chapter goes in a beat. Both start where the format says.
  const [marks, setMarks] = useState<ChapterMarks>(() => marksForKind(kind));
  const [split, setSplit] = useState<PassageSplit>(() =>
    splitForKind(kind, addsToProject(kind) ? (file?.project.format ?? 'short_story') : (formatForKind(kind) ?? 'screenplay')),
  );
  const [fileCast, setFileCast] = useState(true);
  const [keepLocations, setKeepLocations] = useState(true);
  // One story or many (addendum 22 §2): only the short-story format asks.
  const [stories, setStories] = useState<'one' | 'many'>('one');
  /**
   * **What the project this makes is called** (addendum 33 §10a, from Ken:
   * *I named the project Dylan's Tales, but in the save it's calling it the
   * name of the first script… it's not maintaining the name that I give it*).
   *
   * Every other way of making a project asks: the New project panel will not
   * create one without a title, that being *the first decision of the work*
   * in its own words. An import made one and **never asked at all** — it took
   * the document's own title, or failing that the name of the file on disk,
   * which on a collection means the whole book is named after its first
   * story. Driven before this: a collection made and named *Dylan's Tales*,
   * then one story imported, and the bar read **In For A Pound**.
   *
   * Empty means *what the document says*, so a writer who does not care
   * presses Import exactly as before and nothing about an import changes.
   */
  const [given, setGiven] = useState('');

  const parts = stage.kind === 'read' ? stage.parts : [];
  // What was read, as the format it is going into: the first file, which
  // is the one the project is made from.
  const script = useMemo<ImportedScript | null>(
    () => (parts[0] ? scriptOf(parts[0], format, marks) : null),
    [parts, format, marks],
  );
  const prose = isProseFormat(format);
  /** What the import would call the project with nothing typed (§10a). */
  const wouldCall = script?.title || (parts[0] ? bareName(parts[0].name) : '');
  /**
   * **Only where there is a question left to ask** (addendum 22 §8).
   *
   * One story or many was asked of *the first document* and applied to it
   * alone, so with several files the first was read by a control the rest
   * never saw — the fault Ken reported as two stories merged into one and
   * named after the second. Several documents **answer** it: each file is a
   * story. And a document whose headings are all bare numerals answers it
   * too, a numeral never beginning a story, so there is nothing to divide at.
   */
  const storyHeads = useMemo(() => (script ? storyHeadings(script) : []), [script]);
  const asksOneOrMany = format === 'short_story' && parts.length === 1 && storyHeads.length > 0;
  // The kind already said what this is, so the only format question left is
  // *which* script — and on a book there is none at all.
  const formats = prose ? PROSE_FORMATS : FORMATS;
  const words = WORDS[kind] ?? WORDS['script']!;
  // **What will be made, rather than how many headings there are.** With
  // every mark off a manuscript has no headed scene and is still one chapter,
  // and the figure reading 0 over a document about to arrive whole is the
  // screen disagreeing with the import an inch below it. This is
  // `materialiseScenes`' own filter; a script keeps counting its sluglines,
  // a slugline being a heading rather than a unit.
  const chapters = script
    ? prose
      ? script.scenes.filter((scene) => scene.heading.trim().length > 0 || scene.elements.length > 0).length
      : script.scenes.filter((scene) => scene.heading.trim().length > 0).length
    : 0;

  const read = async (chosen: FileList) => {
    const files = Array.from(chosen);
    setStage({ kind: 'reading', count: files.length });
    const read: Part[] = [];
    const failed: string[] = [];
    for (const one of files) {
      try {
        read.push(await readPart(one, prose));
      } catch (error) {
        const message = error instanceof Error ? error.message : t('{value} could not be read.', { value: one.name });
        failed.push(files.length === 1 ? message : `${one.name}: ${message}`);
      }
    }
    if (read.length === 0) {
      setStage({ kind: 'failed', message: failed[0] ?? t('That file could not be read.') });
      return;
    }
    setStage({ kind: 'read', parts: read, failed });
  };

  const move = (index: number, by: -1 | 1) => {
    if (stage.kind !== 'read') return;
    setStage({ ...stage, parts: shifted(stage.parts, index, by) });
  };

  const drop = (index: number) => {
    if (stage.kind !== 'read') return;
    const left = stage.parts.filter((_part, at) => at !== index);
    setStage(left.length === 0 ? { kind: 'waiting' } : { ...stage, parts: left });
  };

  /**
   * **Onto the end, or into a project of its own** (addendum 33 §10).
   *
   * `into` is what this round appends to: the project this dialog made a
   * moment ago, or the one that was already open where the kind adds to it.
   * With neither, a project is built — and `adoptImport` now gives that
   * document a **file of its own** rather than writing it over the open one,
   * which is what lost Ken a finished story.
   */
  const finish = () => {
    if (!script || stage.kind !== 'read') return;
    const named = (part: Part): string => scriptOf(part, format, marks).title || bareName(part.name);
    const into = landed?.file ?? (adding ? file : null);
    if (into) {
      let next = into;
      const names: string[] = [];
      for (const part of stage.parts) {
        const one = scriptOf(part, format, marks);
        const title = one.title || bareName(part.name);
        const added = format === 'series' ? appendImportedEpisode(next, one, { title }) : appendImportedStory(next, one, { title });
        if (!added) continue;
        next = added.file;
        names.push(title);
      }
      if (names.length === 0) return;
      onAdded(next, landedNames(next, names.length, names));
      setStage({ kind: 'waiting' });
      return;
    }
    const firstName = script.title || bareName(stage.parts[0]!.name);
    // **With several documents each one is a story** (addendum 22 §8): the
    // files answered the question, so the first is read exactly as every one
    // after it rather than by a control the rest never saw.
    let built = buildProjectFromImport(script, {
      format,
      fileCast,
      keepLocations,
      stories: asksOneOrMany ? stories : 'one',
      passages: split,
    }).file;
    // A series' first script is its first episode, on a page of its own,
    // so that what follows is the second (addendum 22 §4a).
    if (format === 'series') built = ensureFirstEpisode(built, { title: firstName });
    const names = [named(stage.parts[0]!)];
    if (takesSeveral(format)) {
      for (const part of stage.parts.slice(1)) {
        const next = scriptOf(part, format, marks);
        const title = next.title || bareName(part.name);
        const added = format === 'series' ? appendImportedEpisode(built, next, { title }) : appendImportedStory(built, next, { title });
        if (added) {
          built = added.file;
          names.push(title);
        }
      }
    }
    // One document read as a collection makes several stories out of one
    // file, so what arrived is counted off the project rather than off the
    // files — a sentence naming one story over a project holding four is the
    // screen disagreeing with the import that just ran.
    const arrived = takesSeveral(format) ? Math.max(names.length, countParts(built)) : 1;
    /**
     * **And it is called what the writer called it** (§10a). `nameProject`
     * reaches the file on disk through `suggestedFileName`, the row in the
     * library and every running head, and touches nothing inside the
     * project — the first story keeps the title it came in under, a
     * collection not being its first story.
     */
    onImported(nameProject(built, given), landedNames(built, arrived, names));
    setStage({ kind: 'waiting' });
    // **A format made of parts stays open and offers the next one**, which is
    // the whole of Ken's ask; anything else is one document and is done.
    if (!takesSeveral(format)) onClose();
  };

  const close = () => {
    setStage({ kind: 'waiting' });
    onClose();
  };

  /**
   * Whether another round may be asked for yet. A project made here is
   * adopted by the host, and until the window is actually standing in it an
   * append would be written **over the project still open** — which is the
   * fault this section exists to remove, so it is refused rather than raced.
   */
  const ready = landed === null || (file !== null && file.project.id === landed.file.project.id);
  /** The step that says what is in and offers the next one (addendum 33 §10). */
  const showLanded = landed !== null && stage.kind === 'waiting';

  const nouns = nounsFor(format);
  const partNoun = format === 'series' ? 'episode' : isCollection(format) ? 'story' : null;
  // The noun table calls a series' work a script, which is true of each
  // episode and not of what the files together make.
  const wholeNoun = format === 'series' ? t('series') : t(nouns.work).toLowerCase();

  return (
    <dialog ref={dialog} className="track-dialog import-dialog" aria-label={t(words.title)} onClose={close}>
      {open ? (
        <>
          <header className="track-dialog-title">
            <span className="bar-title">{t(words.title)}</span>
            <button type="button" className="ghost" aria-label={t('Close')} onClick={close}>
              ×
            </button>
          </header>

          <div className="page-setup-body">
            <input
              ref={picker}
              type="file"
              multiple
              accept={words.accept}
              aria-label={t(words.picker)}
              className="import-picker"
              onChange={(event) => {
                if (event.target.files && event.target.files.length > 0) void read(event.target.files);
              }}
            />

            {stage.kind === 'waiting' && !showLanded ? <p className="muted">{t(words.explain)}</p> : null}

            {/* **What landed, and the offer of the next one** (addendum 33
                §10, from Ken: *there needs to be a button for next story. And
                when you add it, it adds it onto the end*). A finished work is
                brought in one document at a time, so the screen stays up and
                says what it now holds rather than closing and leaving a
                writer to find the menu again. */}
            {showLanded && landed ? (
              <div className="import-landed">
                <p>
                  {landed.names.length === 1
                    ? tr('{name} is in.', { name: <strong>{landed.names[0]}</strong> })
                    : partNoun === 'episode'
                      ? tr('{count} episodes are in: {names}.', { count: <strong>{landed.names.length}</strong>, names: landed.names.join(', ') })
                      : partNoun === 'story'
                        ? tr('{count} stories are in: {names}.', { count: <strong>{landed.names.length}</strong>, names: landed.names.join(', ') })
                        : tr('{count} documents are in: {names}.', { count: <strong>{landed.names.length}</strong>, names: landed.names.join(', ') })}{' '}
                  {partNoun === 'episode'
                    ? countParts(landed.file) === 1
                      ? t('1 episode in the series now.')
                      : t('{count} episodes in the series now.', { count: countParts(landed.file) })
                    : partNoun === 'story'
                      ? countParts(landed.file) === 1
                        ? t('1 story in the {whole} now.', { whole: wholeNoun })
                        : t('{count} stories in the {whole} now.', { count: countParts(landed.file), whole: wholeNoun })
                      : ''}
                </p>
                <p className="muted small">
                  {ready
                    ? partNoun === 'episode'
                      ? t('Another episode goes on the end, after what is already here. Nothing already in the series is touched.')
                      : partNoun === 'story'
                        ? t('Another story goes on the end, after what is already here. Nothing already in the {whole} is touched.', { whole: wholeNoun })
                        : t('Another document goes on the end, after what is already here. Nothing already in the {whole} is touched.', { whole: wholeNoun })
                    : t('Opening it…')}
                </p>
              </div>
            ) : null}

            {stage.kind === 'reading' ? (
              <p className="muted">{stage.count === 1 ? t('Reading the document…') : t('Reading {count} documents…', { count: stage.count })}</p>
            ) : null}

            {stage.kind === 'failed' ? (
              <p className="error" role="alert">
                {stage.message}
              </p>
            ) : null}

            {script ? (
              <Found script={script} prose={prose} divisions={chapters} divisionWord={nouns.unitPlural} />
            ) : null}

            {script ? (
              <>
                <h4>{t('What to make of it')}</h4>
                {/*
                  **What it is called, first** (§10a, from Ken: *it's not
                  maintaining the name that I give it when I create the
                  project*).

                  It stands above the format and the marks on addendum 02
                  §4a's ordering: **what a thing is comes before what is done
                  to it**, and the name is the one field here that reaches
                  outside the import — the file on disk, the library row, the
                  running heads. The placeholder is what the import would
                  call it, so the field says what will happen rather than
                  demanding an answer, and pressing Import without touching
                  it does exactly what it did before.

                  **Absent where no project is being made** (`landed`,
                  `adding`): adding a story to a collection already open has
                  nothing to name, and a box that renamed the open project
                  from inside an import would be a second answer to what the
                  project is called.
                */}
                {landed || adding ? null : (
                  <label className="field">
                    {t('Project name')}
                    <input
                      aria-label={t('Project name')}
                      value={given}
                      placeholder={wouldCall}
                      onChange={(event) => setGiven(event.target.value)}
                    />
                  </label>
                )}
                {/* **Only where there is still a question.** The kind chosen
                    at the door said a novel is a novel; what it did not say
                    is which of the four kinds of script this is, so that is
                    the one format control left (addendum 33).

                    **And absent where no project is being made** (`landed`,
                    `adding`), the project-name box's own condition one block
                    up, for a sharper version of its reason (addendum 33 §12):
                    the format is the **open project's**, which is why it is
                    what this control is initialised from — so the only thing
                    a writer could do with it here is make the reading of
                    their document disagree with the book it is going into,
                    and it is on exactly the screen where somebody is asking
                    whether the import is about to put their story somewhere
                    they did not mean. */}
                {landed || adding || (prose && kind !== 'collection') ? null : (
                  <label className="field">
                    {t('Format')}
                    <select
                      aria-label={t('Format')}
                      value={format}
                      onChange={(event) => {
                        const next = event.target.value as ProjectFormat;
                        setFormat(next);
                        setSplit(defaultSplit(next));
                      }}
                    >
                      {formats.map((one) => (
                        <option key={one} value={one}>
                          {formatName(one)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Where the chapters fall, and how much of one is in a beat
                    (addendum 33). Both are a book's alone: a script's scene
                    is its own division and has been one beat since the
                    importer was written. */}
                {prose ? (
                  <>
                    <fieldset className="import-marks">
                      <legend>{t('Divide it at')}</legend>
                      {CHAPTER_MARKS.map((mark) => (
                        <label className="check" key={mark.id}>
                          <input
                            type="checkbox"
                            aria-label={mark.label}
                            checked={marks[mark.id]}
                            onChange={(event) => setMarks({ ...marks, [mark.id]: event.target.checked })}
                          />
                          <span>
                            {mark.label}
                            <span className="import-mark-note">{mark.note}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    {/* Said in words, and read off the document rather than
                        estimated: turning one off moves the chapter figure
                        above. */}
                    <p className="muted small" role="status">
                      {describeMarks(marks, chapters, format)}
                    </p>

                    {/* **Nothing names a unit itself** (addendum 16 §6c): a
                        collection's are Sections and a textbook's too, and
                        the label stands beside a figure that already reads
                        the noun table. */}
                    <label className="field">
                      Each {nouns.unit.toLowerCase()} arrives as
                      <select
                        aria-label={t('Each {unit} arrives as', { unit: nouns.unit.toLowerCase() })}
                        value={split}
                        onChange={(event) => setSplit(event.target.value as PassageSplit)}
                      >
                        <option value="chapter">One {nouns.sub.toLowerCase()}, to divide by hand</option>
                        <option value="scene">A {nouns.sub.toLowerCase()} for every scene break</option>
                        <option value="paragraph">A {nouns.sub.toLowerCase()} for every paragraph</option>
                      </select>
                    </label>
                    <p className="muted small">
                      {split === 'chapter'
                        ? t('The {unit} comes in whole. The {unit2} and {sub} tools on the manuscript bar divide it where you want.', { unit: nouns.unit.toLowerCase(), unit2: nouns.unit, sub: nouns.sub })
                        : split === 'scene'
                          ? t('A new {sub} starts after every scene break (* * * and the like), the break staying where it is.', { sub: nouns.sub.toLowerCase() })
                          : t('Every paragraph is its own {sub} on the timeline. Right for a short story; a long book arrives as hundreds of them.', { sub: nouns.sub.toLowerCase() })}
                    </p>
                  </>
                ) : null}
                {/* The short-story format holds one story or many, and a
                    document cannot say which it is (addendum 22 §2): its
                    headings divide one story into sections, or begin a story
                    each. Asked here, where it is decided. */}
                {asksOneOrMany ? (
                  <fieldset className="import-stories">
                    <legend>{t('What the document is')}</legend>
                    <label>
                      <input type="radio" name="import-stories" aria-label={t('One story')} checked={stories === 'one'} onChange={() => setStories('one')} />
                      {t('One story — its headings divide it into sections, and the first names it.')}
                    </label>
                    <label>
                      <input type="radio" name="import-stories" aria-label={t('A collection')} checked={stories === 'many'} onChange={() => setStories('many')} />
                      {storyHeads.length === 1
                        ? t('A collection — each named heading begins a story (1 of it here: {heads}). A numeral on its own divides a story rather than beginning one. More can be added later from File ▸ Import… ▸ More stories.', { heads: storyHeads.slice(0, 3).join(', ') })
                        : t('A collection — each named heading begins a story ({count} of them here: {heads}). A numeral on its own divides a story rather than beginning one. More can be added later from File ▸ Import… ▸ More stories.', {
                            count: storyHeads.length,
                            heads: `${storyHeads.slice(0, 3).join(', ')}${storyHeads.length > 3 ? '…' : ''}`,
                          })}
                    </label>
                  </fieldset>
                ) : format === 'short_story' && parts.length === 1 ? (
                  // **Absent with the reason in its place.** Nothing in this
                  // document could begin a story — its divisions are numerals,
                  // which is how a short story divides inside itself — so it
                  // comes in as one and there is no question to put.
                  <p className="muted small">
                    {t('This document is one story. Nothing in it is a heading that would begin another — a numeral on its own divides a story rather than beginning one. Add the next from File ▸ Add stories to the collection…')}
                  </p>
                ) : null}
                {/* **Said before the press**, because the room that opens is
                    not the one an import has always landed in (addendum 33,
                    Ken: *in between, it will create the layout where you can
                    reorder how the stories are*). */}
                {landsInLayout(format) ? (
                  <p className="muted small">
                    {t('The Layout room opens on them, where the order is dragged and the chapter pages are set.')}
                  </p>
                ) : null}
                {/* A book has no cast list to file and no sluglines to write
                    up, so the two choices are absent rather than greyed. */}
                {isProseFormat(format) ? null : (
                  <>
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={t('File the cast')}
                        checked={fileCast}
                        onChange={(event) => setFileCast(event.target.checked)}
                      />
                      <span>{t('File the cast under main, recurring and minor by how much they speak')}</span>
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={t('Keep the locations')}
                        checked={keepLocations}
                        onChange={(event) => setKeepLocations(event.target.checked)}
                      />
                      <span>{t('Write each location up under Research → Locations')}</span>
                    </label>
                  </>
                )}

                {/* Several files (addendum 22 §4a): the order they are listed
                    in is the order they go in, and on a format made of one
                    document the rest are said to be left out. */}
                {stage.kind === 'read' && parts.length > 1 ? (
                  <div className="import-more">
                    {partNoun ? (
                      <>
                        <h4>{tr('{length} files, in order', { length: parts.length })}</h4>
                        <ol className="import-list import-order" aria-label={t('Files in order')}>
                          {parts.map((part, index) => {
                            const one = scriptOf(part, format, marks);
                            const counted = countOf(one);
                            const title = one.title || bareName(part.name);
                            return (
                              <li key={`${part.name}-${index}`}>
                                <span className="import-order-title">
                                  <span className="muted">{index + 1}.</span> {title}
                                </span>
                                <span className="muted">
                                  {t('{count} {unit}', { count: counted.divisions, unit: t(counted.divisions === 1 ? nouns.unit : nouns.unitPlural).toLowerCase() })} ·{' '}
                                  {counted.words === 1 ? t('1 word') : t('{words} words', { words: counted.words.toLocaleString('en-US') })}
                                </span>
                                <span className="import-order-moves">
                                  <button type="button" className="ghost small" aria-label={t('Move {title} up', { title })} disabled={index === 0} onClick={() => move(index, -1)}>
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    className="ghost small"
                                    aria-label={t('Move {title} down', { title })}
                                    disabled={index === parts.length - 1}
                                    onClick={() => move(index, 1)}
                                  >
                                    ↓
                                  </button>
                                </span>
                                <button type="button" className="ghost small" aria-label={`Leave out ${title}`} onClick={() => drop(index)}>
                                  ×
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                        <p className="muted small">
                          {tr('The first makes the {wholeNoun}; each after it is the next {partNoun}, on a page of its own.', { wholeNoun: wholeNoun, partNoun: partNoun })}
                        </p>
                      </>
                    ) : (
                      <p className="muted small" role="note">
                        {tr(
                          parts.length - 1 === 1
                            ? N_('One more file was chosen and will be left out: a {work} is one document. Choose <0>Series or episodic</0> or <1>Short stories and collections</1> to bring them in one after another.')
                            : N_('{parts} more files were chosen and will be left out: a {work} is one document. Choose <0>Series or episodic</0> or <1>Short stories and collections</1> to bring them in one after another.'),
                          { parts: String(parts.length - 1), work: nouns.work.toLowerCase(), 0: (s) => <em>{s}</em>, 1: (s) => <em>{s}</em> },
                        )}
                      </p>
                    )}
                  </div>
                ) : null}
              </>
            ) : null}

            {stage.kind === 'read' && stage.failed.length > 0 ? (
              <>
                <h4>{t('Not read')}</h4>
                <ul className="import-warnings">
                  {stage.failed.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>

          <footer className="page-setup-actions">
            {showLanded ? (
              <>
                <button type="button" className="ghost" onClick={close}>
                  {t('Done')}
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={!ready}
                  onClick={() => picker.current?.click()}
                >
                  {partNoun === 'episode' ? t('Import another episode…') : t('Import another story…')}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="ghost" onClick={close}>
                  {landed ? t('Done') : t('Cancel')}
                </button>
                <button type="button" className="ghost" onClick={() => picker.current?.click()}>
                  {script ? t('Choose others…') : t('Choose files…')}
                </button>
                <button type="button" className="primary" disabled={!script} onClick={finish}>
                  {landed || adding ? t('Add to the end') : t('Import')}
                </button>
              </>
            )}
          </footer>
        </>
      ) : null}
    </dialog>
  );
}

/** What the reader found, before anything is made from it. */
function Found({
  script,
  prose,
  divisions,
  divisionWord,
}: {
  script: ImportedScript;
  prose: boolean;
  divisions: number;
  /** What this format calls them, from the noun table: never the literal word. */
  divisionWord: string;
}) {
  const speeches = script.characters.reduce(
    (total: number, person: ImportedCharacter) => total + person.speeches,
    0,
  );

  const elements = script.scenes.flatMap((scene: ImportedScene) => scene.elements);
  const count = (type: string) => elements.filter((element) => element.type === type).length;

  return (
    <div className="import-found">
      <div className="report-figures">
        {/* A script's divisions are scenes whatever format it is going into;
            a book's are read off the noun table, so an instructional import
            counts Sections and a novel Chapters rather than one literal word
            for both (addendum 16 §6c). */}
        <Figure label={prose ? divisionWord : t('Scenes')} value={String(divisions)} />
        {prose ? (
          <>
            <Figure label={t('Paragraphs')} value={String(count('paragraph') + count('blockquote'))} />
            <Figure label={t('Headings')} value={String(count('heading'))} />
            <Figure label={t('Pictures')} value={String(count('figure'))} />
          </>
        ) : (
          <>
            <Figure label={t('Characters')} value={String(script.characters.length)} />
            <Figure label={t('Locations')} value={String(script.locations.length)} />
            <Figure label={t('Speeches')} value={String(speeches)} />
          </>
        )}
      </div>

      {script.title ? (
        <p className="muted small">
          {script.title}
          {script.author ? ` — ${script.author}` : ''}
        </p>
      ) : null}

      {/*
        **A book's divisions are not its locations.** `script.locations` is
        read off the headings, which in a screenplay are sluglines and in a
        manuscript are the chapters — so a novel drew *Where it happens* over
        CHAPTER ONE, CHAPTER THREE: THE ROAD, each with *1 scene* beside it:
        addendum 16 §6c's vocabulary fault on the one screen a writer uses to
        decide whether the reader found their chapters. What they want to see
        there is exactly that list, said as what it is and in the format's own
        noun, with how much is under each rather than a count of scenes a book
        does not have.
      */}
      {prose ? (
        <>
          <h4>{tr('The {divisionWord}', { divisionWord: divisionWord.toLowerCase() })}</h4>
          <ul className="import-list">
            {script.scenes
              .filter((scene: ImportedScene) => scene.heading.trim().length > 0)
              .slice(0, 12)
              .map((scene: ImportedScene, index: number) => (
                <li key={`${scene.heading}-${index}`}>
                  <span>{scene.heading}</span>
                  <span className="muted">
                    {scene.elements.length === 1 ? t('1 paragraph') : t('{count} paragraphs', { count: scene.elements.length })}
                  </span>
                </li>
              ))}
            {divisions > 12 ? <li className="muted">{tr('and {divisions} more', { divisions: divisions - 12 })}</li> : null}
          </ul>
        </>
      ) : null}

      {script.characters.length > 0 ? (
        <>
          <h4>{t('Who is in it')}</h4>
          <ul className="import-list">
            {script.characters.slice(0, 12).map((person: ImportedCharacter) => (
              <li key={person.name}>
                <span>{person.name}</span>
                <span className="muted">
                  {/* Somebody the action names and never gives a line to is in
                      the cast on purpose (§18); "0 speeches" reads like the
                      reader failed to find their lines. */}
                  {person.speeches === 0
                    ? t('named in the action')
                    : person.speeches === 1
                      ? t('1 speech')
                      : t('{count} speeches', { count: person.speeches })}{' '}
                  · {person.scenes === 1 ? t('1 scene') : t('{count} scenes', { count: person.scenes })}
                </span>
              </li>
            ))}
            {script.characters.length > 12 ? (
              <li className="muted">{tr('and {length} more', { length: script.characters.length - 12 })}</li>
            ) : null}
          </ul>
        </>
      ) : null}

      {!prose && script.locations.length > 0 ? (
        <>
          <h4>{t('Where it happens')}</h4>
          <ul className="import-list">
            {script.locations.slice(0, 8).map((place: ImportedLocation) => (
              <li key={place.name}>
                <span>{place.name}</span>
                <span className="muted">
                  {place.scenes === 1 ? t('1 scene') : t('{count} scenes', { count: place.scenes })}
                  {place.where === 'unknown' ? '' : ` · ${place.where}`}
                </span>
              </li>
            ))}
            {script.locations.length > 8 ? <li className="muted">{tr('and {length} more', { length: script.locations.length - 8 })}</li> : null}
          </ul>
        </>
      ) : null}

      {script.warnings.length > 0 ? (
        <>
          <h4>{t('Worth a look')}</h4>
          <ul className="import-warnings">
            {script.warnings.map((warning: string) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="report-figure">
      <span className="report-figure-value">{value}</span>
      <span className="report-figure-label">{label}</span>
    </div>
  );
}
