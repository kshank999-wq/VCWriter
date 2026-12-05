import { SAMPLES, type Sample } from '../samples';
import { useEffect, useState } from 'react';
import {
  builtElsewhere,
  describeProjectFolder,
  startableFormatCards,
  formatCardDetail,
  type ProjectFormat,
  type ProjectFolder,
  formatName,
} from '@vcwriter/domain';
// The stacked lockup (docs/brand.md), cut for this screen by
// brand/logo/derive.mjs. Bundled by Vite, so it ships inside the app and the
// renderer's `img-src 'self'` policy covers it.
import logo from '../assets/logo-stacked.webp';
import { t, useLanguage } from '../i18n';

/** A project found in the projects folder (addendum 34 §9). */
interface FolderProject {
  path: string;
  title: string;
  format: string | null;
  modifiedAt: string;
}

interface WelcomeProps {
  onCreate(input: { title: string; format: ProjectFormat; author?: string }): void;
  onOpen(): void;
  /** Somebody else's script: Final Draft, Word or a PDF (addendum 02 §18, 21). */
  onImport(): void;
  /**
   * The project list, and deleting from it (spec §4).
   *
   * Offered here as well as in the File menu, because the menu belongs to a
   * window with a project open and this is the screen a writer is on when
   * they have decided they have too many of them.
   */
  onProjects(): void;
  /** Open one of the sample projects as a new project of the writer's own (from Ken, 12 November). */
  onSample?(sample: Sample): void;
  /**
   * Bumped when the project list changes underneath this screen — a delete,
   * usually. The recents are read from the same store, and a list still
   * offering a project that has just been deleted is a list nobody trusts.
   */
  projectsChanged?: number;
  onOpenPath(path: string): void;
  /** Set when a project is already open, so this screen can be left again. */
  onCancel?(): void;
  /** What to go back to, named, so the way out says where it goes. */
  openTitle?: string;
  error: string | null;
}

/**
 * **The cards are the domain's** (`FORMAT_CARDS`, addendum 35 §7): the site's
 * module chooser reads the same list, so the two cannot drift.
 */
export function Welcome({
  onCreate,
  onOpen,
  onImport,
  onProjects,
  onSample,
  projectsChanged = 0,
  onOpenPath,
  onCancel,
  openTitle,
  error,
}: WelcomeProps) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [format, setFormat] = useState<ProjectFormat>('screenplay');
  const [recents, setRecents] = useState<string[]>([]);
  /**
   * Where this project will be written (addendum 34).
   *
   * Asked of the host rather than composed here — a row drawn with a guessed
   * folder in it would be a second answer to the one question this is for.
   * Three states, and the third is the one that matters: `'asking'` while the
   * host is being asked, the answer once it comes, and **null where it cannot
   * answer at all**, which draws no row. A host that does not know where
   * projects go must not be made to say something about it, and **an effect
   * that throws takes the whole screen down** (addendum 25 §4g), so the ask is
   * guarded as well as the answer.
   */
  const [home, setHome] = useState<ProjectFolder | 'asking' | null>('asking');
  const [choosing, setChoosing] = useState(false);
  // The one format this program does not start, which is what the
  // advertisement at the foot of the panel is about. Null would take it off
  // the screen with nothing else to change.
  const studio = builtElsewhere('game');
  useLanguage();

  useEffect(() => {
    void window.vcwriter.recentProjects().then((result) => {
      if (result.ok && result.data) setRecents(result.data);
    });
  }, [projectsChanged]);

  /**
   * **Every project in the projects folder** (addendum 34 §9, from Ken: *if you
   * have the program installed on a Mac or a PC or both and different
   * computers, that you can point them all to the same drive. And then when you
   * open it on any computer, that always has the relevant file*). Recents are
   * this machine's memory; the folder is shared, so this is the list that is
   * the same on every computer pointed at it. Read again when the folder
   * changes. Absent where the host cannot list a folder.
   */
  const [inFolder, setInFolder] = useState<{ projects: FolderProject[]; notDownloaded: number } | null>(null);
  const folderPath = home && home !== 'asking' ? home.path : null;
  useEffect(() => {
    const ask = window.vcwriter.projectsInFolder?.();
    if (!ask) return;
    void ask
      .then((result) => setInFolder(result.ok && result.data ? { projects: result.data.projects, notDownloaded: result.data.notDownloaded } : null))
      .catch(() => setInFolder(null));
  }, [projectsChanged, folderPath]);

  useEffect(() => {
    const ask = window.vcwriter.projectsFolder?.();
    if (!ask) {
      setHome(null);
      return;
    }
    void ask.then((result) => setHome(result.ok && result.data ? result.data : null)).catch(() => setHome(null));
  }, []);

  const chooseFolder = async () => {
    setChoosing(true);
    try {
      const result = await window.vcwriter.chooseProjectsFolder();
      if (result.ok && result.data) setHome(result.data);
    } finally {
      setChoosing(false);
    }
  };

  return (
    <div className="welcome">
      <header className="welcome-header">
        <img src={logo} alt={t('VC Writer')} className="welcome-logo" width={720} height={563} />
        <p>{t('Start a project, or pick up where you left off.')}</p>
        {onCancel ? (
          // Arrived here from the File menu with work already open. Nothing
          // has happened to it yet, and this is the way back to it.
          <button type="button" className="ghost welcome-back" onClick={onCancel}>
            ← {openTitle ? t('Back to {title}', { title: openTitle }) : t('Back to the project')}
          </button>
        ) : null}
      </header>

      <section className="panel">
        <h2>{t('New project')}</h2>
        <label>
          {t('Title')}
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('Untitled')} />
        </label>
        <label>
          {t('Author')}
          <input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder={t('Your name')} />
        </label>
        <fieldset>
          <legend>{t('Format')}</legend>
          {/* Every card is a choice, and the one format that is not a choice
              is not among them (§2a). A door standing in a row of toggles has
              to announce three times over that it is not one of them; outside
              the grid it needs to announce nothing, because nothing about it
              claims to be a format. */}
          <div className="format-options">
            {startableFormatCards().map((option) => (
              <button
                key={option.value}
                type="button"
                className="format-option"
                aria-pressed={format === option.value}
                onClick={() => setFormat(option.value)}
              >
                <strong>{t(formatName(option.value))}</strong>
                <span>{t(formatCardDetail(option))}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {/*
          Where the file goes (addendum 34, Ken's own sentence).

          **Here rather than after the press.** The question was always asked —
          by a save dialog that appeared once Create was pressed, over a screen
          that had not mentioned it — so the folder could be set and never
          seen, and the one the program had picked was the only one it ever
          offered. This is §2a's rule read properly rather than broken: nothing
          that is *not part of making the project* may stand between the format
          and the button, and where the project is written is part of making
          it.
        */}
        {home === null ? null : (
        <fieldset className="project-home">
          <legend>{t('Where it goes')}</legend>
          {home === 'asking' ? (
            <p className="path">{t('Asking this machine…')}</p>
          ) : (
            <>
              <div className="project-home-row">
                <span className="path">{home.path ?? t('This browser’s own storage')}</span>
                {/* Absent rather than greyed where there is nowhere to choose:
                    a button that can only refuse is one a writer never trusts
                    again. */}
                {home.canChoose ? (
                  <button type="button" className="ghost" disabled={choosing} onClick={() => void chooseFolder()}>
                    {choosing ? t('Choosing…') : t('Change…')}
                  </button>
                ) : null}
              </div>
              <p className="muted project-home-note">{t(describeProjectFolder(home))}</p>
            </>
          )}
        </fieldset>
        )}

        <button
          type="button"
          className="primary"
          disabled={title.trim().length === 0}
          onClick={() => onCreate({ title: title.trim(), format, author: author.trim() })}
        >
          {t('Create project')}
        </button>

        {/*
          The advertisement (§2a, Ken's own sentence).

          It is **at the foot of this panel rather than between the grid and
          the button**: a writer scanning the formats for *video game* looks
          around in the same glance, and nothing may stand between choosing a
          format and pressing Create project.

          `studio` is `builtElsewhere('game')`, so the program and the address
          are the domain's; the **words are this screen's own and are Ken's**,
          because an advertisement is copy rather than a reading, and this is
          the only surface that carries it.
        */}
        {studio ? (
          <aside className="elsewhere-ad">
            <p className="elsewhere-ask">{t('Need to write a narrative interaction script?')}</p>
            <p className="elsewhere-note">
              {t('Branching choices, consequences and a map of how a player reaches a scene are {program}’s — a program of its own.', { program: studio.name })}
            </p>
            <a className="elsewhere-go" href={studio.url} target="_blank" rel="noreferrer">
              {t('See {program}', { program: studio.name })} <span aria-hidden>↗</span>
            </a>
            {/* An address is one word, hyphens and all: left to wrap it broke
                at its own hyphen, `vc-` over `gamestudio.com`, which a reader
                cannot tell from `vcgamestudio.com`. */}
            <p className="elsewhere-host">
              <span className="format-host">{studio.host}</span>
            </p>
          </aside>
        ) : null}
      </section>

      <section className="panel">
        <h2>{t('Open')}</h2>
        <button type="button" onClick={onOpen}>
          {t('Open a project file…')}
        </button>
        <button type="button" onClick={onImport}>
          {t('Import — a script, a novel, a book or a collection…')}
        </button>
        <button type="button" onClick={onProjects}>
          {t('Projects on this machine…')}
        </button>
        {onSample ? (
          <details className="welcome-samples">
            <summary>{t('Open a sample…')}</summary>
            <p className="muted small">
              {t('One for each kind of project, from public-domain classics and a few written for VC Writer. Each opens as a new project of your own to try things in.')}
            </p>
            <ul>
              {SAMPLES.map((sample) => (
                <li key={sample.format}>
                  <button type="button" className="welcome-sample" onClick={() => onSample(sample)}>
                    <strong>{sample.title}</strong>
                    <span className="muted small">
                      {t(formatName(sample.format as ProjectFormat))}
                      {sample.author ? ` · ${sample.author}` : ''}
                    </span>
                    <span className="small">{sample.about}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {inFolder && (inFolder.projects.length > 0 || inFolder.notDownloaded > 0) ? (
          <>
            <h3 className="welcome-subhead">{t('In your projects folder')}</h3>
            <ul className="recents">
              {inFolder.projects.map((one) => (
                <li key={one.path}>
                  <button type="button" className="link" onClick={() => onOpenPath(one.path)}>
                    {one.title || one.path.split(/[\\/]/).pop()}
                  </button>
                  <span className="path">
                    {one.format ? `${t(formatName(one.format as ProjectFormat))} · ` : ''}
                    {new Date(one.modifiedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </li>
              ))}
            </ul>
            {inFolder.notDownloaded > 0 ? (
              <p className="muted small">
                {inFolder.notDownloaded === 1
                  ? t('1 more is in the cloud drive but not on this computer yet. Open the folder in Finder or File Explorer to bring it down.')
                  : t('{count} more are in the cloud drive but not on this computer yet. Open the folder in Finder or File Explorer to bring them down.', { count: inFolder.notDownloaded })}
              </p>
            ) : null}
            <h3 className="welcome-subhead">{t('Opened on this computer')}</h3>
          </>
        ) : null}
        {recents.length > 0 ? (
          <ul className="recents">
            {recents.map((recent) => (
              <li key={recent}>
                <button type="button" className="link" onClick={() => onOpenPath(recent)}>
                  {recent.split(/[\\/]/).pop()}
                </button>
                <span className="path">{recent}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{t('No recent projects yet.')}</p>
        )}
      </section>

      {error ? <p className="error" role="alert">{error}</p> : null}
    </div>
  );
}
