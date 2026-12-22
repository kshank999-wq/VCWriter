/**
 * The menu bar (addendum 02 §13).
 *
 * One description of the menus, used twice: the bar drawn in the window —
 * which is what the browser preview has, and what Windows shows — and the
 * native application menu the main process builds from the same list, so a
 * Mac gets its menus where a Mac keeps them and every accelerator works
 * whether or not the window has focus on a text box.
 *
 * A menu item is a **command name and a label**, nothing else. What a command
 * does lives in the workspace, which is the only place that knows what is
 * open; this file knows what the menus contain and what they are called, and
 * that is all it should ever know.
 */

import { t } from './i18n';
import { subWords } from './nouns';
import { exportsDocx, hasBookIndex, hasCastPage, hasChapterPages, isCollection, isInteractive, isProseFormat, isWordProcessor, type ProjectFormat } from '@vcwriter/domain';
import { paneNamesFor } from './panes';

export type CommandId =
  // File
  | 'file.new'
  | 'file.account'
  | 'file.recovery'
  | 'file.new.episode'
  | 'file.open'
  | 'file.import'
  | 'file.openSample'
  | 'help.sample'
  | 'file.importStories'
  | 'file.projects'
  | 'file.save'
  /**
   * Two acts rather than one that did neither (addendum 29 §1). `file.saveAs`
   * has existed since the menus were built, labelled *Save a copy…* and
   * running an ordinary save — so the name is kept for the act it always
   * should have been and the copy gets its own, since the two differ in
   * which file the writer is in afterwards.
   */
  | 'file.saveAs'
  | 'file.saveCopy'
  | 'file.titlePage'
  | 'file.castPage'
  | 'file.exportDocx'
  | 'file.chapterPage'
  | 'file.pageSetup'
  | 'file.print'
  | 'file.exportPdf'
  | 'file.printBoard'
  | 'file.exportBoard'
  | 'file.preferences'
  | 'file.close'
  // Editor
  | 'editor.undo'
  | 'editor.redo'
  | 'editor.find'
  | 'editor.replace'
  | 'editor.findNext'
  | 'editor.daily'
  | 'editor.aiCheck'
  | 'editor.buyCredits'
  | 'editor.final'
  | 'editor.storyGrid'
  | 'editor.index'
  | 'editor.polarity'
  | 'editor.readBack'
  | 'editor.reformat'
  // Reports
  | 'reports.writing'
  | 'reports.story'
  | 'reports.narrative'
  // Window
  | 'window.script'
  | 'window.viewer'
  | 'window.tracks'
  | 'window.inspector'
  | 'window.research'
  | 'window.outliner'
  | 'window.sculptor'
  | 'window.narrative'
  | 'window.layout'
  | 'window.sorter'
  | 'window.editors'
  | 'window.episodes'
  | 'window.beat'
  | 'window.focus'
  | 'window.bringAllBack'
  | 'window.reset'
  | 'window.preferences'
  // Help
  | 'help.guide'
  | 'help.guides'
  | 'help.spec'
  | 'help.about'
  | 'help.credits'
  | 'help.updates'
  | 'help.feedback';

export interface MenuItem {
  command: CommandId;
  label: string;
  /** Electron accelerator syntax; also what the bar prints beside the label. */
  accelerator?: string;
  /** A tick beside the item, for the things that are on or off. */
  checkable?: boolean;
}

export interface Menu {
  id: string;
  label: string;
  /** A `null` is a separator. */
  items: (MenuItem | null)[];
}

/**
 * The menus, for the project that is open (addendum 02 §13).
 *
 * **New project** is one item, not six. Which kind of thing this is going to
 * be is the first decision of the work, and it belongs on the screen where
 * the title and the author are set, beside a description of what each format
 * does — not buried in a menu as a list of nouns.
 *
 * **New episode** is the exception, and appears only in a series. It is not
 * a kind of project; it is a thing you do inside one, and a menu that offers
 * it in a novel is a menu that lies.
 */
export const menusFor = (format: ProjectFormat | null): readonly Menu[] => {
  if (format !== null && isWordProcessor(format)) return documentMenus();
  const names = paneNamesFor(format);
  return [
  {
    id: 'file',
    label: t('File'),
    items: [
      { command: 'file.new', label: t('New project…'), accelerator: 'CmdOrCtrl+N' },
      ...(format === 'series' ? [{ command: 'file.new.episode' as CommandId, label: t('New episode…') }] : []),
      null,
      { command: 'file.open', label: t('Open…'), accelerator: 'CmdOrCtrl+O' },
      // **One item, and the question behind it** (addendum 33, from Ken).
      // This was two — *Import a script…* and *Add stories to the
      // collection…* — which between them covered four of the eight things
      // there are to import and named the format in the label of one of
      // them. What is being imported is asked in the dialog now, where the
      // rows can say what each one does and whether it replaces what is
      // open; `importChoices` decides which are offered.
      { command: 'file.import', label: t('Import…') },
      // From Ken: a finished project to see how everything works.
      { command: 'file.openSample', label: t('Open a sample project…') },
      { command: 'file.projects', label: t('Delete a project…') },
      null,
      { command: 'file.save', label: t('Save'), accelerator: 'CmdOrCtrl+S' },
      // **Save as moves you; a copy leaves one behind.** Shift+S is the save
      // as, which is what every other program puts it on, and the copy takes
      // Alt — it is the rarer act, and the one whose accelerator being pressed
      // by accident should not change where somebody is writing.
      { command: 'file.saveAs', label: t('Save as…'), accelerator: 'CmdOrCtrl+Shift+S' },
      { command: 'file.saveCopy', label: t('Save a copy…'), accelerator: 'CmdOrCtrl+Alt+S' },
      null,
      { command: 'file.titlePage', label: t('Title page…') },
      // A play's cast page (addendum 38 §4), beside the title page it follows.
      ...(format !== null && hasCastPage(format)
        ? [{ command: 'file.castPage' as CommandId, label: t('Cast page…') }]
        : []),
      // The leaf a chapter opens with (addendum 02 §12a). Beside the title
      // page because it is the same kind of thing — a page of the book that
      // is not a page of the manuscript — and absent in a format that prints
      // no such leaf.
      ...(format !== null && hasChapterPages(format)
        ? [{ command: 'file.chapterPage' as CommandId, label: t('Chapter page…') }]
        : []),
      { command: 'file.pageSetup', label: t('Page setup…') },
      { command: 'file.print', label: t('Print…'), accelerator: 'CmdOrCtrl+P' },
      { command: 'file.exportPdf', label: t('Export PDF…'), accelerator: 'CmdOrCtrl+Shift+P' },
      // A script as Word, a paragraph style per element (addendum 38 §7); a
      // book as its manuscript, its citations as Word footnotes (addendum 43 §9).
      ...(format !== null && (exportsDocx(format) || isProseFormat(format))
        ? [{ command: 'file.exportDocx' as CommandId, label: t('Export Word document…') }]
        : []),
      // The board is a second document, not a second view of the first: the
      // frames on their own, for a wall (addendum 05 §8). Only short form
      // has one.
      ...(format === 'short_form'
        ? [
            { command: 'file.printBoard' as CommandId, label: t('Print the board…') },
            { command: 'file.exportBoard' as CommandId, label: t('Export the board as PDF…') },
          ]
        : []),
      null,
      { command: 'file.preferences', label: t('Preferences…'), accelerator: 'CmdOrCtrl+,' },
      // Off the bottom bar and here (from Ken: *recovery and account, that
      // should be in the File menu*).
      { command: 'file.account', label: t('Account…') },
      { command: 'file.recovery', label: t('Recovery…') },
      { command: 'file.close', label: t('Close project') },
    ],
  },
  {
    id: 'editor',
    label: t('Editor'),
    items: [
      // Undo, for everything (addendum 02 §6c, from Ken). It is here rather
      // than in File because taking something back is an edit, and this is the
      // nearest thing this program has to an Edit menu.
      { command: 'editor.undo', label: t('Undo'), accelerator: 'CmdOrCtrl+Z' },
      { command: 'editor.redo', label: t('Redo'), accelerator: 'CmdOrCtrl+Shift+Z' },
      null,
      { command: 'editor.find', label: t('Find…'), accelerator: 'CmdOrCtrl+F' },
      { command: 'editor.findNext', label: t('Find next'), accelerator: 'CmdOrCtrl+G' },
      { command: 'editor.replace', label: t('Find and replace…'), accelerator: 'CmdOrCtrl+Alt+F' },
      null,
      { command: 'editor.reformat', label: t('Reformat pasted text') },
      null,
      // The two editors of spec §8: the daily pass, and the one that reads
      // the whole thing. "More advanced" is where the rest will go.
      { command: 'editor.daily', label: t('Edit Check') },
      // The paid AI check (addendum 47): it points, it never rewrites.
      { command: 'editor.aiCheck', label: t('AI check…') },
      { command: 'editor.buyCredits', label: t('Buy edit credits…') },
      { command: 'editor.final', label: t('Final editor') },
      { command: 'editor.storyGrid', label: t('Story Grid') },
      // Where each scene begins and ends (addendum 13). Every format has
      // scenes that turn, so this one is not gated.
      { command: 'editor.polarity', label: t('Scene polarity') },
      // A book's index (addendum 10 §7), and only a book's: a stack of scripts
      // each numbering from its own page one has no single page for an entry
      // to point at, so the item is absent rather than greyed.
      ...(format !== null && hasBookIndex(format)
        ? [{ command: 'editor.index' as CommandId, label: t('Index…') }]
        : []),
      { command: 'editor.readBack', label: t('Read back') },
    ],
  },
  {
    id: 'reports',
    label: t('Reports'),
    items: [
      { command: 'reports.writing', label: t('Writing log…') },
      { command: 'reports.story', label: t('Story statistics…') },
      // §18's ten reports and §17's export. Absent rather than greyed on a
      // format with no graph (addendum 18 stage 9).
      ...(format !== null && isInteractive(format)
        ? [{ command: 'reports.narrative' as CommandId, label: t('Narrative design…') }]
        : []),
    ],
  },
  {
    id: 'window',
    label: t('Window'),
    items: [
      // Each of these is a section: ticked when it is in a window of its own,
      // and choosing it docks it back (addendum 02 §8).
      // Named for the format in hand: a novel has a Manuscript and a
      // commercial has a Sheet and a Timeline (addendum 02 §6.4, 05 §3e).
      { command: 'window.script', label: t('{name} in its own window', { name: t(names.script) }), checkable: true },
      // Short form has no viewer: screen time from a page count and threads
      // across a thirty are a screenplay's business (addendum 05 §3e).
      ...(format === 'short_form'
        ? []
        : [{ command: 'window.viewer' as CommandId, label: t('{name} in its own window', { name: t(names.viewer) }), checkable: true }]),
      { command: 'window.tracks', label: t('{name} in its own window', { name: t(names.tracks) }), checkable: true },
      { command: 'window.inspector', label: t('Inspector in its own window'), checkable: true },
      // The three rooms. Each is a whole screen's work done beside the
      // writing rather than in it, and each covers the workspace when it is
      // opened over one — which on two monitors is the wrong screen covered.
      { command: 'window.research', label: t('Research in its own window'), checkable: true },
      { command: 'window.outliner', label: t('Outliner in its own window'), checkable: true },
      { command: 'window.sculptor', label: t('Story Sculptor in its own window'), checkable: true },
      { command: 'window.editors', label: t('Editors in its own window'), checkable: true },
      // The fifth room, and a game's alone: a format with no graph has no
      // graph to draw, and a greyed item would say *not yet* about something
      // that is never coming (addendum 18 §10).
      ...(format !== null && isInteractive(format)
        ? [{ command: 'window.narrative' as CommandId, label: t('Narrative map in its own window'), checkable: true }]
        : []),
      // The sixth room, and a book's alone: a screenplay is not set as a book
      // (addendum 20 §9), so the item is absent rather than greyed.
      ...(format !== null && isProseFormat(format)
        ? [{ command: 'window.layout' as CommandId, label: t('Layout in its own window'), checkable: true }]
        : []),
      // The seventh room, and every format's: a page of notes wants sorting
      // whatever is being written from it (addendum 26 §4).
      { command: 'window.sorter' as CommandId, label: t('Note Sorter in its own window'), checkable: true },
      // The rail down the right: a series' episodes, a collection's stories
      // (addendum 22 §3); absent on a format with neither.
      ...(format === 'series'
        ? [{ command: 'window.episodes' as CommandId, label: t('Episodes'), checkable: true }]
        : format !== null && isCollection(format)
          ? [{ command: 'window.episodes' as CommandId, label: t('Stories'), checkable: true }]
          : []),
      { command: 'window.beat', label: t('This {sub} in its own window', { sub: subWords(format).sub }) },
      null,
      { command: 'window.bringAllBack', label: t('Bring everything back') },
      // When the sections have been shuffled about and nothing is where it
      // was, one item puts the workspace back the way it opens: everything
      // docked, in its default place, at its default size.
      { command: 'window.reset', label: t('Reset windows to default') },
      null,
      { command: 'window.focus', label: t('Focus mode'), accelerator: 'CmdOrCtrl+Shift+F', checkable: true },
      { command: 'window.preferences', label: t('Window preferences…') },
    ],
  },
  {
    id: 'help',
    label: t('Help'),
    items: [
      // The guides on vc-writer.com (addendum 35 §9).
      { command: 'help.guide', label: t('Guide for this screen'), accelerator: 'F1' },
      { command: 'help.guides', label: t('All guides') },
      { command: 'help.sample', label: t('Open a sample project…') },
      null,
      { command: 'help.updates', label: t('Check for Updates…') },
      // From Ken: comments and suggestions straight from the program (addendum 50).
      { command: 'help.feedback', label: t('Comments and suggestions…') },
      null,
      { command: 'help.spec', label: t('What this build does') },
      { command: 'help.about', label: t('About VC Writer') },
      { command: 'help.credits', label: t('Open-source credits') },
    ],
  },
  ];
};

/**
 * **A document's menus** (addendum 42): the word processor's, which is most
 * of what Word puts in its File and Edit menus and none of a story's rooms.
 * The ribbon over the page does the formatting; these are the acts that
 * belong to the file and the keys everybody already knows.
 */
const documentMenus = (): readonly Menu[] => [
  {
    id: 'file',
    label: t('File'),
    items: [
      { command: 'file.new', label: t('New project…'), accelerator: 'CmdOrCtrl+N' },
      null,
      { command: 'file.open', label: t('Open…'), accelerator: 'CmdOrCtrl+O' },
      { command: 'file.projects', label: t('Delete a project…') },
      null,
      { command: 'file.save', label: t('Save'), accelerator: 'CmdOrCtrl+S' },
      { command: 'file.saveAs', label: t('Save as…'), accelerator: 'CmdOrCtrl+Shift+S' },
      { command: 'file.saveCopy', label: t('Save a copy…'), accelerator: 'CmdOrCtrl+Alt+S' },
      null,
      { command: 'file.pageSetup', label: t('Page setup…') },
      { command: 'file.print', label: t('Print…'), accelerator: 'CmdOrCtrl+P' },
      { command: 'file.exportPdf', label: t('Export PDF…'), accelerator: 'CmdOrCtrl+Shift+P' },
      { command: 'file.exportDocx', label: t('Export Word document…') },
      null,
      { command: 'file.preferences', label: t('Preferences…'), accelerator: 'CmdOrCtrl+,' },
      // Off the bottom bar and here (from Ken: *recovery and account, that
      // should be in the File menu*).
      { command: 'file.account', label: t('Account…') },
      { command: 'file.recovery', label: t('Recovery…') },
      { command: 'file.close', label: t('Close project') },
    ],
  },
  {
    id: 'editor',
    label: t('Edit'),
    items: [
      { command: 'editor.undo', label: t('Undo'), accelerator: 'CmdOrCtrl+Z' },
      { command: 'editor.redo', label: t('Redo'), accelerator: 'CmdOrCtrl+Shift+Z' },
      null,
      { command: 'editor.find', label: t('Find…'), accelerator: 'CmdOrCtrl+F' },
      { command: 'editor.findNext', label: t('Find next'), accelerator: 'CmdOrCtrl+G' },
      // Word's own key for Replace: Ctrl+Alt+F is Word's footnote, and a
      // document takes it for that (addendum 42 §18).
      { command: 'editor.replace', label: t('Replace…'), accelerator: 'CmdOrCtrl+H' },
    ],
  },
  {
    id: 'window',
    label: t('Window'),
    items: [
      { command: 'window.research', label: t('Research in its own window'), checkable: true },
      null,
      { command: 'window.preferences', label: t('Window preferences…') },
    ],
  },
  {
    id: 'help',
    label: t('Help'),
    items: [
      // The guides on vc-writer.com (addendum 35 §9).
      { command: 'help.guide', label: t('Guide for this screen'), accelerator: 'F1' },
      { command: 'help.guides', label: t('All guides') },
      { command: 'help.sample', label: t('Open a sample project…') },
      null,
      { command: 'help.updates', label: t('Check for Updates…') },
      // From Ken: comments and suggestions straight from the program (addendum 50).
      { command: 'help.feedback', label: t('Comments and suggestions…') },
      null,
      { command: 'help.spec', label: t('What this build does') },
      { command: 'help.about', label: t('About VC Writer') },
      { command: 'help.credits', label: t('Open-source credits') },
    ],
  },
];

/** The menus with nothing open: everything a project does not decide (as the module loaded; `menusFor(null)` for now). */
export const MENUS: readonly Menu[] = menusFor(null);

/** The accelerator as a reader of the menu should see it, per platform. */
export const prettyAccelerator = (accelerator: string, mac: boolean): string =>
  accelerator
    .replace('CmdOrCtrl', mac ? '⌘' : 'Ctrl')
    .replace('Shift', mac ? '⇧' : 'Shift')
    .replace('Alt', mac ? '⌥' : 'Alt')
    .replace(/\+/g, mac ? '' : '+');

/**
 * Whether a keystroke is this accelerator. Used by the in-app bar, which has
 * to do its own matching because there is no native menu in a browser.
 */
export const matchesAccelerator = (event: KeyboardEvent, accelerator: string): boolean => {
  const parts = accelerator.split('+');
  const key = (parts[parts.length - 1] as string).toLowerCase();
  const wantsMod = parts.includes('CmdOrCtrl');
  const wantsShift = parts.includes('Shift');
  const wantsAlt = parts.includes('Alt');
  const hasMod = event.metaKey || event.ctrlKey;
  return (
    event.key.toLowerCase() === key &&
    wantsMod === hasMod &&
    wantsShift === event.shiftKey &&
    wantsAlt === event.altKey
  );
};
