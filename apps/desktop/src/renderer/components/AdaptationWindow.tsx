import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  adaptationOf,
  beatsForUnit,
  resolveAnchor,
  type StructuralUnitId,
  addScreenplayCharacter,
  detectDialogue,
  changeCount,
  passageChanges,
  startMaterialBaseline,
  addMustShowItem,
  ensureCharacter,
  breakdown,
  createAdaptation,
  dismissIntroduction,
  draftOf,
  draftChangedSinceSync,
  exportScreenplay,
  introductionCandidates,
  linkCharacter,
  liveLinks,
  misplacedIntroductions,
  passageStatus,
  placeIntroduction,
  recordSync,
  screenplayToWrite,
  sendPassage,
  setDraft,
  syncOf,
  unlinkedCopy,
  type AdaptationLabel,
  type SceneHeading,
  type BeatId,
  type ProjectFile,
} from '@vcwriter/domain';
import { N_, t, useLanguage } from '../i18n';
import { StoryView } from './StoryView';
import { InnerLifeProvider, innerLifeCount } from './InnerLife';
import { ChangesPanel } from './AdaptationChanges';
import { DialoguePass } from './DialoguePass';
import { AiLabels } from './AiLabels';
import { HeadingFields, placeFromWords } from './HeadingFields';
import { ReadBackDialog } from './ReadBackDialog';
import { TextHighlightsContext, type TextHighlight } from './script-asides';
import { tell } from '../ask';

/**
 * **The Adaptation page** (the novel-to-screenplay spec, Phase 1, from Ken,
 * 24 December 2026). The novel on the left, its screenplay on the right, both
 * live editors, and the label bar underneath: select words in the novel, pick
 * what they are, and a copy lands in the screenplay, linked back. Sending
 * always copies; nothing here changes the novel unless the writer types in it.
 *
 * Every send, skip and label goes through the project's own `update`, so it
 * is undone like anything else. The screenplay is held with the novel until
 * it is exported; after that this page keeps the linked file in step, both
 * ways, with no manual sync.
 */

type Label = Exclude<AdaptationLabel, never>;

const LABELS: ReadonlyArray<{ id: Label; name: string; key: string; speaks?: boolean }> = [
  { id: 'scene_heading', name: N_('Scene heading'), key: '1' },
  { id: 'description', name: N_('Description'), key: '2' },
  { id: 'slug_line', name: N_('Slug line'), key: '7' },
  { id: 'character', name: N_('Character'), key: '3', speaks: true },
  { id: 'dialogue', name: N_('Dialogue'), key: '4', speaks: true },
  { id: 'voice_over', name: N_('Voice-over'), key: '5', speaks: true },
  { id: 'thought', name: N_('Thought'), key: '6', speaks: true },
  { id: 'skip', name: N_('Skip'), key: '0' },
];

const KIND_NAMES: Record<string, string> = {
  setting: N_('Setting'),
  characters: N_('Characters'),
  dialogue: N_('Dialogue'),
  description: N_('Description'),
  thoughts: N_('Thoughts'),
  transition: N_('Transitions'),
  skipped: N_('Skipped'),
};

const STATUS_NAMES = { unhandled: N_('Unhandled'), sent: N_('Sent'), skipped: N_('Skipped'), changed: N_('Changed') } as const;

interface Selection {
  elementId: string;
  start: number;
  end: number;
  text: string;
  /** Nothing was selected: the cursor was only in the paragraph, so the whole of it stands. */
  whole?: boolean;
}

export function AdaptationWindow({
  file,
  open,
  projectPath,
  onUpdate,
  onClose,
  onOpenScreenplay,
}: {
  file: ProjectFile;
  open: boolean;
  /** The novel's own file, recorded on the screenplay so it can find its way back. */
  projectPath: string | null;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
  /** Open the linked screenplay in the Screenwriting module (the novel saved first). */
  onOpenScreenplay(path: string): void;
}) {
  useLanguage();
  const adaptations = file.adaptations ?? [];
  const [chosenId, setChosenId] = useState<string | null>(null);
  const adaptation = (chosenId ? adaptationOf(file, chosenId) : null) ?? adaptations[0] ?? null;
  const id = adaptation?.id ?? null;
  const draft = useMemo(() => (adaptation ? draftOf(adaptation) : null), [adaptation]);

  const [mode, setMode] = useState<'manuscript' | 'breakdown' | 'dialogue' | 'ai'>('manuscript');
  const [selection, setSelection] = useState<Selection | null>(null);
  const [speakerId, setSpeakerId] = useState<string>('');
  const [lockScroll, setLockScroll] = useState(false);
  const [split, setSplit] = useState(50);
  const [collapsed, setCollapsed] = useState<'none' | 'novel' | 'screenplay'>('none');
  const [narrowTab, setNarrowTab] = useState<'novel' | 'screenplay'>('novel');
  const [narrow, setNarrow] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [introFor, setIntroFor] = useState<string | null>(null);
  const [charactersOpen, setCharactersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [innerOpen, setInnerOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [readingBack, setReadingBack] = useState(false);
  const [speakerAsk, setSpeakerAsk] = useState<{ label: Label; selection: Selection } | null>(null);
  /** The speaker the next send uses, chosen in the picker: applied once the state has it. */
  const [sendAfterPick, setSendAfterPick] = useState<{ label: Label; selection: Selection } | null>(null);
  useEffect(() => {
    if (sendAfterPick && speakerId) {
      const go = sendAfterPick;
      setSendAfterPick(null);
      send(go.label, undefined, go.selection);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendAfterPick, speakerId]);
  const [headingAsk, setHeadingAsk] = useState<{ selection: Selection; heading: SceneHeading } | null>(null);
  const [syncConflict, setSyncConflict] = useState<{ file: ProjectFile; hash: string } | null>(null);
  const [syncSay, setSyncSay] = useState<string | null>(null);
  const novelPane = useRef<HTMLDivElement>(null);
  const screenplayPane = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const screenplayCursor = useRef<string | null>(null);
  // And where the caret was in that line, so a send can go into the line itself.
  const screenplayCaret = useRef<number | null>(null);

  // ------------------------------------------------- narrow windows: tabs
  useEffect(() => {
    if (!open || !body.current || typeof ResizeObserver !== 'function') return undefined;
    const watch = new ResizeObserver(() => setNarrow((body.current?.clientWidth ?? 1000) < 760));
    watch.observe(body.current);
    return () => watch.disconnect();
  }, [open]);

  // ------------------------------------------------- the novel selection
  const readSelection = useCallback(() => {
    const active = document.activeElement as HTMLTextAreaElement | null;
    if (!active || !novelPane.current?.contains(active) || typeof active.selectionStart !== 'number') return;
    const row = active.closest('[data-element-id]');
    const elementId = row?.getAttribute('data-element-id');
    if (!elementId) return;
    const value = active.value ?? '';
    const [from, to] = active.selectionStart === active.selectionEnd ? [0, value.length] : [active.selectionStart, active.selectionEnd ?? 0];
    setSelection({ elementId, start: from, end: to, text: value.slice(from, to), whole: active.selectionStart === active.selectionEnd });
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const listen = () => readSelection();
    document.addEventListener('selectionchange', listen);
    return () => document.removeEventListener('selectionchange', listen);
  }, [open, readSelection]);
  // Where the cursor sits in the screenplay, and where in its line: the next
  // send lands there. Read again as the writer leaves the line to select in
  // the novel, which is the moment the caret is where they meant it.
  useEffect(() => {
    if (!open) return undefined;
    const note = (target: EventTarget | null) => {
      const box = target as HTMLTextAreaElement | null;
      if (!box || !screenplayPane.current?.contains(box)) return;
      screenplayCursor.current = box.closest('[data-element-id]')?.getAttribute('data-element-id') ?? null;
      screenplayCaret.current = typeof box.selectionStart === 'number' && box.tagName === 'TEXTAREA' ? box.selectionStart : null;
    };
    const focus = (event: FocusEvent) => note(event.target);
    const moved = () => note(document.activeElement);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', focus);
    document.addEventListener('selectionchange', moved);
    return () => {
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', focus);
      document.removeEventListener('selectionchange', moved);
    };
  }, [open]);

  // ------------------------------------------------------------- sending
  const send = (label: Label, heading?: SceneHeading, chosen: Selection | null = selection) => {
    const selection = chosen;
    if (!id || !selection || selection.end <= selection.start) {
      setNotice(t('Select words in the novel first, or put the cursor in a paragraph to use the whole of it.'));
      return;
    }
    // A scene heading is built in its parts first: INT./EXT., the place, the time (from Ken).
    if (label === 'scene_heading' && !heading) {
      // Only words chosen name the place; a paragraph the cursor is merely in leaves it to be typed.
      const place = selection.whole ? '' : placeFromWords(selection.text);
      const record = (draft?.locations ?? []).concat(file.locations ?? []).find((one) => one.name.toUpperCase() === place);
      setHeadingAsk({ selection, heading: { setting: record?.setting || 'INT.', place, time: record?.time || 'DAY' } });
      return;
    }
    const entry = LABELS.find((one) => one.id === label)!;
    // No speaker yet: the line asks who it is, from a list, as a screenplay does (from Ken).
    if (entry.speaks && !speakerId && (label === 'dialogue' || label === 'character')) {
      setSpeakerAsk({ label, selection });
      return;
    }
    let created: string | null = null;
    onUpdate((current) => {
      // **Voice-over is the narrator** (from Ken): the novel's narrator where the
      // Dialogue tab names one, else a NARRATOR in the screenplay alone.
      if (label === 'voice_over') {
        const narratorId = adaptationOf(current, id)?.narratorId ?? null;
        if (narratorId) return sendPassage(current, id, { elementId: selection.elementId, start: selection.start, end: selection.end, label, speakerId: narratorId, afterScreenplayElementId: screenplayCursor.current, screenplayCaret: screenplayCaret.current }).file;
        const narrator = addScreenplayCharacter(current, id, 'Narrator');
        return sendPassage(narrator.file, id, { elementId: selection.elementId, start: selection.start, end: selection.end, label, screenplaySpeakerId: narrator.characterId, afterScreenplayElementId: screenplayCursor.current, screenplayCaret: screenplayCaret.current }).file;
      }
      const result = sendPassage(current, id, {
        elementId: selection.elementId,
        start: selection.start,
        end: selection.end,
        label,
        // A speaker is a novel character, or (s:…) one made in the screenplay alone.
        speakerId: entry.speaks && speakerId && !speakerId.startsWith('s:') ? speakerId : null,
        screenplaySpeakerId: entry.speaks && speakerId.startsWith('s:') ? speakerId.slice(2) : null,
        afterScreenplayElementId: screenplayCursor.current,
        screenplayCaret: screenplayCaret.current,
        heading: heading ?? null,
      });
      created = result.createdCharacterId;
      return result.file;
    });
    screenplayCursor.current = null;
    screenplayCaret.current = null;
    setNotice(
      label === 'skip'
        ? t('Marked Skip: handled, nothing sent.')
        : label === 'thought'
          ? t('Left as an inner-life note in the screenplay, and added to the Must show list.')
          : t('Sent as {label}.', { label: t(entry.name) }),
    );
    // A character made by this send: their introduction is the next step.
    if (created && speakerId && !speakerId.startsWith('s:')) setIntroFor(speakerId);
  };

  /** Tag the selected novel passage Must show: an item on the speaker's screenplay list. */
  const mustShow = () => {
    if (!id || !selection || selection.end <= selection.start) {
      setNotice(t('Select words in the novel first, or put the cursor in a paragraph to use the whole of it.'));
      return;
    }
    onUpdate((current) => {
      let next = current;
      let characterId: string | null = null;
      if (speakerId) {
        const ensured = ensureCharacter(next, id, speakerId);
        next = ensured.file;
        characterId = ensured.screenplayCharacterId;
      }
      const one = adaptationOf(next, id);
      return one ? setDraft(next, id, addMustShowItem(draftOf(one), { characterId, text: selection.text }).file) : next;
    });
    setNotice(t('Added to the Must show list.'));
  };

  // Shortcuts: Ctrl+1 to Ctrl+6, Ctrl+0 for Skip, while the page is open.
  useEffect(() => {
    if (!open) return undefined;
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      const entry = LABELS.find((one) => one.key === event.key);
      if (!entry || !novelPane.current?.contains(document.activeElement)) return;
      event.preventDefault();
      send(entry.id);
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });

  // ---------------------------------------------------- status in the margin
  /**
   * **What has been sent stays highlighted** (from Ken), each in its label's
   * colour: dialogue, description, character and the rest, and skipped words
   * greyed. Read off the links as they stand, so a deleted screenplay line
   * takes its highlight with it.
   */
  const highlights = useMemo(() => {
    if (!adaptation) return null;
    const byElement = new Map<string, TextHighlight[]>();
    const add = (elementId: string, mark: TextHighlight) => byElement.set(elementId, [...(byElement.get(elementId) ?? []), mark]);
    for (const link of liveLinks(adaptation)) {
      const at = resolveAnchor(file, link.anchor);
      if (at) add(at.elementId, { start: at.start, end: at.end, kind: link.label });
    }
    for (const skip of adaptation.skips) {
      const at = resolveAnchor(file, skip.anchor);
      if (at) add(at.elementId, { start: at.start, end: at.end, kind: 'skip' });
    }
    return (elementId: string) => byElement.get(elementId) ?? null;
  }, [file, adaptation]);

  // Phase 4: what changed in the novel since it was sent, worked out from both as they are.
  const changes = useMemo(() => (adaptation ? passageChanges(file, adaptation) : []), [file, adaptation]);
  const statusRules = useMemo(() => {
    if (!adaptation) return '';
    const rules: string[] = [];
    const changedHere = new Set(changes.filter((one) => one.kind === 'changed').map((one) => one.novelElementId));
    const live = liveLinks(adaptation);
    const seen = new Set<string>();
    for (const link of live) seen.add(link.anchor.elementId);
    for (const skip of adaptation.skips) seen.add(skip.anchor.elementId);
    for (const elementId of seen) {
      if (!/^[\w-]+$/.test(elementId)) continue;
      const plain = passageStatus(adaptation, elementId);
      const status = changedHere.has(elementId) ? 'changed' : plain;
      if (status === 'unhandled') continue;
      const word = t(STATUS_NAMES[status]);
      const colour = status === 'changed' ? '#e0a040' : status === 'sent' ? 'var(--gold)' : 'var(--muted)';
      rules.push(`.adapt-novel [data-element-id="${elementId}"]{position:relative;${status === 'skipped' ? 'opacity:.55;' : `box-shadow:inset 3px 0 0 ${colour};`}}`);
      rules.push(`.adapt-novel [data-element-id="${elementId}"]::after{content:"${word}";position:absolute;right:0;top:-11px;font:600 9px/1 var(--ui-font,system-ui);letter-spacing:.06em;text-transform:uppercase;color:${colour};}`);
    }
    for (const link of live) {
      if (!/^[\w-]+$/.test(link.screenplayElementId)) continue;
      rules.push(`.adapt-screenplay [data-element-id="${link.screenplayElementId}"]{box-shadow:inset 3px 0 0 var(--gold);}`);
    }
    // The screenplay's side of a flag: Novel changed, or Source removed.
    for (const change of changes) {
      const word = change.kind === 'changed' ? t('Novel changed') : t('Source removed');
      for (const link of change.links) {
        if (!/^[\w-]+$/.test(link.screenplayElementId)) continue;
        rules.push(`.adapt-screenplay [data-element-id="${link.screenplayElementId}"]{position:relative;box-shadow:inset 3px 0 0 #e0a040;}`);
        rules.push(`.adapt-screenplay [data-element-id="${link.screenplayElementId}"]::after{content:"${word}";position:absolute;right:0;top:-11px;font:600 9px/1 var(--ui-font,system-ui);letter-spacing:.06em;text-transform:uppercase;color:#e0a040;}`);
      }
    }
    return rules.join('\n');
  }, [adaptation, changes]);

  /** Clicking a sent passage brings its match into view in the other pane. */
  /**
   * A scene heading added by hand has no words of the novel's behind it: it
   * goes to the start of the chapter its scene was made for (from Ken: *if you
   * highlight the scene heading, it'll take the cursor to that place in the
   * novel*).
   */
  const chapterStartFor = (screenplayElementId: string): string | undefined => {
    if (!adaptation || !draft) return undefined;
    const beat = draft.beats.find((one) => one.manuscript.elements.some((element) => (element.id as string) === screenplayElementId));
    const line = beat?.manuscript.elements.find((element) => (element.id as string) === screenplayElementId);
    if (!beat || line?.type !== 'scene_heading') return undefined;
    const novelUnitId = adaptation.sceneLinks.find((one) => one.screenplayUnitId === (beat.unitId as string))?.novelUnitId;
    if (!novelUnitId) return undefined;
    const first = beatsForUnit(file, novelUnitId as StructuralUnitId).flatMap((one) => one.manuscript.elements)[0];
    return first ? (first.id as string) : undefined;
  };

  const jump = (from: 'novel' | 'screenplay', elementId: string, takeCursor = true) => {
    if (!adaptation) return;
    const live = liveLinks(adaptation);
    const match =
      from === 'novel'
        ? live.find((link) => link.anchor.elementId === elementId)?.screenplayElementId
        : (live.find((link) => link.screenplayElementId === elementId)?.anchor.elementId ?? chapterStartFor(elementId));
    if (!match) return;
    const pane = from === 'novel' ? screenplayPane.current : novelPane.current;
    const target = pane?.querySelector(`[data-element-id="${match}"]`);
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      // In the novel, the cursor goes there too — on an Alt-click only.
      if (from === 'screenplay' && takeCursor) (target.querySelector('textarea') as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
      target.classList.add('adapt-flash');
      window.setTimeout(() => target.classList.remove('adapt-flash'), 1200);
    }
  };
  /**
   * **Alt-click finds the match; a plain click is for writing** (from Ken: *when
   * I go to edit the paragraphs in the screenplay … it snaps back to the
   * paragraph where the words came from. I should be able to edit any of the
   * text*). Every plain click on a screenplay line used to jump, and the jump
   * put the cursor in the novel, so a sent paragraph could not be clicked into
   * and rewritten. Now only Alt-click jumps, on either side. A plain click on a
   * scene heading still brings its place in the novel into view, but the
   * cursor stays where the writer put it, in the heading being typed.
   */
  const clickIn = (from: 'novel' | 'screenplay') => (event: React.MouseEvent) => {
    const row = (event.target as HTMLElement).closest('[data-element-id]');
    const elementId = row?.getAttribute('data-element-id');
    if (!elementId) return;
    if (event.altKey) {
      jump(from, elementId);
      return;
    }
    const heading = from === 'screenplay' && draft?.beats.some((beat) =>
      beat.manuscript.elements.some((element) => (element.id as string) === elementId && element.type === 'scene_heading'));
    if (heading) jump(from, elementId, false);
  };

  // Lock scroll: the screenplay follows the novel, linked passage level with linked passage.
  useEffect(() => {
    if (!open || !lockScroll || !adaptation) return undefined;
    const scroller = novelPane.current?.querySelector('.script-sheet, .script-pages');
    if (!scroller) return undefined;
    const follow = () => {
      const top = scroller.getBoundingClientRect().top;
      const live = liveLinks(adaptation);
      for (const link of live) {
        const left = novelPane.current?.querySelector(`[data-element-id="${link.anchor.elementId}"]`);
        if (!left) continue;
        const box = left.getBoundingClientRect();
        if (box.bottom < top) continue;
        const right = screenplayPane.current?.querySelector(`[data-element-id="${link.screenplayElementId}"]`);
        const other = screenplayPane.current?.querySelector('.script-sheet, .script-pages');
        if (right && other) other.scrollTop += right.getBoundingClientRect().top - box.top;
        break;
      }
    };
    scroller.addEventListener('scroll', follow, { passive: true });
    return () => scroller.removeEventListener('scroll', follow);
  }, [open, lockScroll, adaptation]);

  // --------------------------------------------- keeping the linked file in step
  const path = adaptation?.screenplayPath ?? null;
  const readLinked = useCallback(async () => {
    if (!id || !path || !window.vcwriter?.readProject) return;
    const read = await window.vcwriter.readProject(path);
    if (!read.ok || !read.data) {
      setSyncSay(t('The screenplay file was not found at {path}. Export again to choose where it is.', { path }));
      return;
    }
    const sync = syncOf(file, id);
    if (sync && sync.hash === read.data.contentHash) return;
    if (draftChangedSinceSync(file, id) && sync) {
      setSyncConflict({ file: read.data.file, hash: read.data.contentHash });
      return;
    }
    // Edited in Screenwriting since: that is the screenplay now.
    onUpdate((current) => recordSync(setDraft(current, id, read.data!.file), id, read.data!.contentHash));
    setSyncSay(t('Brought in the changes made to the screenplay in Screenwriting.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, path]);
  useEffect(() => {
    if (!open) return undefined;
    void readLinked();
    const focus = () => void readLinked();
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }, [open, readLinked]);
  const fingerprintNow = adaptation ? adaptation.draft : null;
  useEffect(() => {
    if (!open || !id || !path || !window.vcwriter?.writeLinkedProject || syncConflict) return undefined;
    if (!draftChangedSinceSync(file, id)) return undefined;
    const timer = window.setTimeout(async () => {
      const screenplay = screenplayToWrite(file, id);
      if (!screenplay) return;
      const sync = syncOf(file, id);
      const written = await window.vcwriter!.writeLinkedProject!({ path, file: screenplay, expectedHash: sync?.hash ?? null });
      if (written.ok && written.data) {
        const hash = written.data.contentHash;
        onUpdate((current) => recordSync(current, id, hash));
        setSyncSay(null);
      } else if (written.code === 'held') {
        setSyncSay(t('The screenplay is open in Screenwriting elsewhere. What is sent here waits until it is closed there.'));
      } else if (written.code === 'changed') {
        void readLinked();
      } else {
        setSyncSay(written.error ?? t('The screenplay file could not be written.'));
      }
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id, path, fingerprintNow, syncConflict]);

  // An export made before the baseline was kept: start it from what is there now.
  useEffect(() => {
    if (open && id && adaptation?.screenplayPath && Object.keys(adaptation.materialBaseline ?? {}).length === 0) {
      onUpdate((current) => startMaterialBaseline(current, id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id, adaptation?.screenplayPath]);

  // ------------------------------------------------------------- export
  const doExport = async (include: { research: boolean; outlineAndSculptor: boolean }) => {
    if (!id || !adaptation) return;
    if (!window.vcwriter?.pickSavePath || !window.vcwriter?.writeLinkedProject) {
      await tell(t('Exporting a linked screenplay works in the desktop app.'));
      return;
    }
    const chosen = await window.vcwriter.pickSavePath({ suggestedName: `${file.project.title} (screenplay)` });
    if (!chosen.ok || !chosen.data) return;
    const target = chosen.data;
    const made = exportScreenplay(file, id, { path: target, novelPath: projectPath, ...include });
    const written = await window.vcwriter.writeLinkedProject({ path: target, file: made.screenplay, expectedHash: null });
    if (!written.ok || !written.data) {
      await tell(written.error ?? t('The screenplay file could not be written.'));
      return;
    }
    const hash = written.data.contentHash;
    onUpdate((current) => recordSync(exportScreenplay(current, id, { path: target, novelPath: projectPath, ...include }).file, id, hash));
    setExporting(false);
    setNotice(t('Exported. What you send from now on goes into {path}.', { path: target }));
  };
  const saveUnlinked = async () => {
    if (!draft) return;
    if (!window.vcwriter?.pickSavePath || !window.vcwriter?.writeLinkedProject) {
      await tell(t('Saving a copy works in the desktop app.'));
      return;
    }
    const chosen = await window.vcwriter.pickSavePath({ suggestedName: `${file.project.title} (screenplay, copy)` });
    if (!chosen.ok || !chosen.data) return;
    const written = await window.vcwriter.writeLinkedProject({ path: chosen.data, file: unlinkedCopy(draft), expectedHash: null });
    setNotice(written.ok ? t('Saved an unlinked copy at {path}.', { path: chosen.data }) : (written.error ?? t('The copy could not be saved.')));
  };
  const openInScreenwriting = async () => {
    if (!path) {
      setExporting(true);
      setNotice(t('Export the screenplay first, so it has a file of its own to open.'));
      return;
    }
    onOpenScreenplay(path);
  };

  if (!open) return null;

  // ------------------------------------------------------ before the first
  if (!adaptation || !draft || !id) {
    return (
      <div className="research-room adapt-room" role="dialog" aria-label={t('Adaptation')}>
        <header className="adapt-head">
          <h2>{t('Adaptation')}</h2>
          <button type="button" className="ghost" onClick={onClose}>
            {t('Exit')}
          </button>
        </header>
        <div className="adapt-start">
          <p>{t('Build a screenplay from this novel while you go on writing it: the novel on the left, the screenplay on the right. Select words in the novel, choose what they are, and a copy lands in the screenplay, linked back. The novel is never changed.')}</p>
          <button type="button" className="primary" onClick={() => onUpdate((current) => createAdaptation(current).file)}>
            {t('Start the screenplay')}
          </button>
        </div>
      </div>
    );
  }

  const novelCharacters = file.characters.filter((one) => !one.deletedAt);
  // Characters made in the screenplay alone, not from anyone in the novel.
  const screenplayOnly = draft.characters.filter((one) => !one.deletedAt && !adaptation.characterLinks.some((link) => link.screenplayCharacterId === one.id));
  const needing = adaptation.characterLinks.filter((link) => link.introductionStatus === 'needed');
  const misplaced = misplacedIntroductions(adaptation);
  const scenes = breakdown(file, adaptation);
  const unhandled = scenes.reduce((total, scene) => total + scene.unhandled, 0);
  const show = (pane: 'novel' | 'screenplay') => (narrow ? narrowTab === pane : collapsed !== pane);

  const screenplayUpdate = (mutate: (current: ProjectFile) => ProjectFile) =>
    onUpdate((current) => {
      const one = adaptationOf(current, id);
      return one ? setDraft(current, id, mutate(draftOf(one))) : current;
    });

  return (
    <div className="research-room adapt-room" role="dialog" aria-label={t('Adaptation')}>
      <style>{statusRules}</style>
      <header className="adapt-head">
        <h2>{t('Adaptation')}</h2>
        {adaptations.length > 1 ? (
          <select aria-label={t('Which adaptation')} value={id} onChange={(event) => setChosenId(event.target.value)}>
            {adaptations.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        ) : null}
        <span className="chip-group" role="group" aria-label={t('Novel pane')}>
          <button type="button" className={mode === 'manuscript' ? 'chip on' : 'chip'} aria-pressed={mode === 'manuscript'} onClick={() => setMode('manuscript')}>
            {t('Manuscript')}
          </button>
          <button type="button" className={mode === 'breakdown' ? 'chip on' : 'chip'} aria-pressed={mode === 'breakdown'} onClick={() => setMode('breakdown')}>
            {t('Breakdown')}
          </button>
          <button type="button" className={mode === 'dialogue' ? 'chip on' : 'chip'} aria-pressed={mode === 'dialogue'} onClick={() => setMode('dialogue')} title={t('The dialogue the app found, with each speaker guessed')}>
            {t('Dialogue')}
          </button>
          <button type="button" className={mode === 'ai' ? 'chip on' : 'chip'} aria-pressed={mode === 'ai'} onClick={() => setMode('ai')} title={t('Optional AI suggestions for labels, paid in edit credits')}>
            {t('AI labels')}
          </button>
        </span>
        <label className="adapt-toggle">
          <input type="checkbox" checked={lockScroll} onChange={(event) => setLockScroll(event.target.checked)} /> {t('Lock scroll')}
        </label>
        <button type="button" className={innerOpen ? 'ghost on' : 'ghost'} aria-pressed={innerOpen} onClick={() => setInnerOpen((was) => !was)}>
          {t('Inner life')}
          {innerLifeCount(draft) > 0 ? ` (${innerLifeCount(draft)})` : ''}
        </button>
        <button type="button" className={changesOpen ? 'ghost on' : 'ghost'} aria-pressed={changesOpen} onClick={() => setChangesOpen((was) => !was)}>
          {t('Changes')}
          {changeCount(file, adaptation) > 0 ? ` (${changeCount(file, adaptation)})` : ''}
        </button>
        <button type="button" className="ghost" onClick={() => setCharactersOpen(true)}>
          {t('Characters')}
          {needing.length > 0 ? ` (${t('{count} need an introduction', { count: needing.length })})` : ''}
        </button>
        <span className="adapt-gap" />
        <span className="muted small">{path ? t('Linked to {path}', { path }) : t('Held with the novel until it is exported')}</span>
        <button type="button" className="ghost" onClick={() => setExporting(true)}>
          {path ? t('Export options…') : t('Export screenplay…')}
        </button>
        <button type="button" className="ghost" onClick={() => void saveUnlinked()}>
          {t('Save an unlinked copy…')}
        </button>
        <button type="button" className="ghost" onClick={() => void openInScreenwriting()}>
          {t('Open in Screenwriting')}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t('Exit')}
        </button>
      </header>

      {syncSay || misplaced.length > 0 ? (
        <p className="adapt-notice" role="status">
          {syncSay}
          {misplaced.length > 0 ? ` ${t('{count} introduction(s) are no longer at the character’s first appearance, after scenes were reordered.', { count: misplaced.length })}` : ''}
        </p>
      ) : null}
      {syncConflict ? (
        <p className="adapt-notice" role="alert">
          {t('The screenplay was changed in Screenwriting and here since they were last in step.')}
          <button type="button" className="ghost" onClick={() => {
            const read = syncConflict;
            onUpdate((current) => recordSync(setDraft(current, id, read.file), id, read.hash));
            setSyncConflict(null);
          }}>
            {t('Use the file’s version')}
          </button>
          <button type="button" className="ghost" onClick={() => {
            const read = syncConflict;
            // In step with the file's hash, but not its contents: the next write puts this version there.
            onUpdate((current) => {
              const synced = recordSync(current, id, read.hash);
              return { ...synced, adaptationSync: synced.adaptationSync.map((one) => (one.adaptationId === id ? { ...one, draftFingerprint: '' } : one)) };
            });
            setSyncConflict(null);
          }}>
            {t('Keep the version here')}
          </button>
        </p>
      ) : null}

      {narrow ? (
        <div className="chip-group adapt-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={narrowTab === 'novel'} className={narrowTab === 'novel' ? 'chip on' : 'chip'} onClick={() => setNarrowTab('novel')}>
            {t('Novel')}
          </button>
          <button type="button" role="tab" aria-selected={narrowTab === 'screenplay'} className={narrowTab === 'screenplay' ? 'chip on' : 'chip'} onClick={() => setNarrowTab('screenplay')}>
            {t('Screenplay')}
          </button>
        </div>
      ) : null}

      <div className="adapt-body" ref={body}>
        {show('novel') ? (
          <section
            className="adapt-pane adapt-novel"
            ref={novelPane}
            aria-label={t('Novel')}
            style={!narrow && collapsed === 'none' ? { flexBasis: `${split}%` } : undefined}
            onClickCapture={clickIn('novel')}
          >
            <div className="adapt-pane-head">
              <strong>{t('Novel')}</strong>
              <span className="muted small">{t('{count} paragraphs unhandled', { count: unhandled })}</span>
              {!narrow ? (
                <button type="button" className="ghost small" onClick={() => setCollapsed(collapsed === 'novel' ? 'none' : 'novel')} aria-label={t('Collapse the novel pane')}>
                  ⇤
                </button>
              ) : null}
            </div>
            {mode === 'manuscript' ? (
              <TextHighlightsContext.Provider value={highlights}>
              <StoryView
                file={file}
                selectedBeatId={null}
                onSelectBeat={() => undefined}
                onUpdate={onUpdate}
                focusMode={false}
                focusTitleBeatId={null}
                onTitleFocused={() => undefined}
                dictationShortcut={null}
              />
              </TextHighlightsContext.Provider>
            ) : mode === 'ai' ? (
              <AiLabels
                file={file}
                adaptationId={id}
                onUpdate={onUpdate}
                onShow={(elementId) => {
                  setMode('manuscript');
                  window.setTimeout(() => novelPane.current?.querySelector(`[data-element-id="${elementId}"]`)?.scrollIntoView({ block: 'center' }), 60);
                }}
                onHeading={(chosen) => send('scene_heading', undefined, { ...chosen, whole: false })}
              />
            ) : mode === 'dialogue' ? (
              <DialoguePass
                file={file}
                adaptationId={id}
                onUpdate={onUpdate}
                onShow={(elementId) => {
                  setMode('manuscript');
                  window.setTimeout(() => novelPane.current?.querySelector(`[data-element-id="${elementId}"]`)?.scrollIntoView({ block: 'center' }), 60);
                }}
              />
            ) : (
              <Breakdown
                scenes={scenes}
                file={file}
                onShow={(elementId) => {
                  setMode('manuscript');
                  window.setTimeout(() => novelPane.current?.querySelector(`[data-element-id="${elementId}"]`)?.scrollIntoView({ block: 'center' }), 60);
                }}
                onLabel={(elementId, label) => {
                  const element = file.beats.flatMap((beat) => beat.manuscript.elements).find((one) => one.id === elementId);
                  if (!element) return;
                  onUpdate((current) => sendPassage(current, id, { elementId, start: 0, end: element.text.length, label }).file);
                }}
                onJump={(elementId) => jump('novel', elementId)}
              />
            )}
          </section>
        ) : null}
        {!narrow && collapsed === 'none' ? (
          <div
            className="adapt-divider"
            role="separator"
            aria-orientation="vertical"
            aria-label={t('Drag to resize the panes')}
            onPointerDown={(event) => {
              const box = body.current?.getBoundingClientRect();
              if (!box) return;
              (event.target as HTMLElement).setPointerCapture(event.pointerId);
              const move = (one: PointerEvent) => setSplit(Math.min(80, Math.max(20, ((one.clientX - box.left) / box.width) * 100)));
              const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
              };
              window.addEventListener('pointermove', move);
              window.addEventListener('pointerup', up);
            }}
          />
        ) : null}
        {show('screenplay') ? (
          <section className="adapt-pane adapt-screenplay" ref={screenplayPane} aria-label={t('Screenplay')} onClickCapture={clickIn('screenplay')}>
            <div className="adapt-pane-head">
              <strong>{t('Screenplay')}</strong>
              <span className="muted small">{t('Alt-click a passage on either side to find its match')}</span>
              {/* Hear the screenplay back (from Ken), each character in their own voice, from the scene the cursor is in. */}
              <button type="button" className="ghost small" onClick={() => setReadingBack(true)} title={t('Hear the screenplay read aloud, each character in their own voice')}>
                ▶ {t('Read aloud')}
              </button>
              {!narrow ? (
                <button type="button" className="ghost small" onClick={() => setCollapsed(collapsed === 'screenplay' ? 'none' : 'screenplay')} aria-label={t('Collapse the screenplay pane')}>
                  ⇥
                </button>
              ) : null}
            </div>
            <InnerLifeProvider file={draft} onUpdate={screenplayUpdate} open={innerOpen} onClose={() => setInnerOpen(false)}>
            <StoryView
              file={draft}
              selectedBeatId={null}
              onSelectBeat={(_beatId: BeatId) => undefined}
              onUpdate={screenplayUpdate}
              focusMode={false}
              focusTitleBeatId={null}
              onTitleFocused={() => undefined}
              dictationShortcut={null}
            />
            </InnerLifeProvider>
          </section>
        ) : null}
      </div>

      <footer className="adapt-labels" role="toolbar" aria-label={t('Labels')}>
        {LABELS.map((one) => (
          <button key={one.id} type="button" className="chip" title={`Ctrl+${one.key}`} onMouseDown={(event) => event.preventDefault()} onClick={() => send(one.id)}>
            <span className={`hl-key hl-${one.id}`} aria-hidden="true" />
            {t(one.name)} <span className="muted small">Ctrl+{one.key}</span>
          </button>
        ))}
        <button type="button" className="chip" title={t('Add the selected passage to the Must show list')} onMouseDown={(event) => event.preventDefault()} onClick={mustShow}>
          {t('Must show')}
        </button>
        <label className="adapt-speaker">
          <span className="muted small">{t('Speaking')}</span>
          <select aria-label={t('Who is speaking')} value={speakerId} onChange={(event) => setSpeakerId(event.target.value)}>
            <option value="">{t('Choose…')}</option>
            {novelCharacters.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
            {screenplayOnly.map((one) => (
              <option key={one.id} value={`s:${one.id}`}>
                {t('{name} (screenplay only)', { name: one.name })}
              </option>
            ))}
          </select>
        </label>
        <span className="adapt-selection muted small" role="status">
          {notice ??
            (selection && selection.end > selection.start
              ? t('Selected: “{words}”', { words: selection.text.length > 70 ? `${selection.text.slice(0, 70)}…` : selection.text })
              : t('Select words in the novel, then choose a label.'))}
        </span>
      </footer>

      {introFor ? <IntroductionDialog file={file} adaptationId={id} novelCharacterId={introFor} onUpdate={onUpdate} onClose={() => setIntroFor(null)} /> : null}
      {charactersOpen ? (
        <CharactersDialog file={file} adaptationId={id} onUpdate={onUpdate} onIntroduce={(novelId) => { setCharactersOpen(false); setIntroFor(novelId); }} onClose={() => setCharactersOpen(false)} />
      ) : null}
      {changesOpen ? (
        <ChangesPanel
          file={file}
          adaptationId={id}
          changes={changes}
          onUpdate={onUpdate}
          onShow={(novelElementId, screenplayElementId) => {
            novelPane.current?.querySelector(`[data-element-id="${novelElementId}"]`)?.scrollIntoView({ block: 'center' });
            if (screenplayElementId) screenplayPane.current?.querySelector(`[data-element-id="${screenplayElementId}"]`)?.scrollIntoView({ block: 'center' });
          }}
          onClose={() => setChangesOpen(false)}
        />
      ) : null}
      {draft ? (
        <ReadBackDialog
          open={readingBack}
          file={draft}
          currentUnitId={
            (screenplayCursor.current ? draft.beats.find((beat) => beat.manuscript.elements.some((one) => (one.id as string) === screenplayCursor.current))?.unitId : null) ??
            null
          }
          onUpdate={screenplayUpdate}
          onClose={() => setReadingBack(false)}
        />
      ) : null}
      {speakerAsk ? (
        <SpeakerPicker
          file={file}
          adaptationId={id}
          selection={speakerAsk.selection}
          people={novelCharacters.map((one) => ({ value: one.id as string, name: one.name }))}
          screenplayOnly={screenplayOnly.map((one) => ({ value: `s:${one.id}`, name: one.name }))}
          onPick={(value) => {
            const ask = speakerAsk;
            setSpeakerAsk(null);
            setSpeakerId(value);
            setSendAfterPick(ask);
          }}
          onNew={(name) => {
            const ask = speakerAsk;
            setSpeakerAsk(null);
            let made: string | null = null;
            onUpdate((current) => {
              const result = addScreenplayCharacter(current, id, name);
              made = result.characterId;
              return result.file;
            });
            if (made) {
              setSpeakerId(`s:${made}`);
              setSendAfterPick(ask);
            }
          }}
          onClose={() => setSpeakerAsk(null)}
        />
      ) : null}
      {headingAsk ? (
        <form
          className="adapt-dialog"
          role="dialog"
          aria-label={t('Scene heading')}
          onSubmit={(event) => {
            event.preventDefault();
            const ask = headingAsk;
            setHeadingAsk(null);
            send('scene_heading', ask.heading, ask.selection);
          }}
        >
          <h3>{t('Scene heading')}</h3>
          <p className="muted small">{t('Interior or exterior, the place, and the time of day. The new scene on the track shows the same.')}</p>
          <HeadingFields value={headingAsk.heading} onChange={(heading) => setHeadingAsk({ ...headingAsk, heading })} autoFocus />
          <div className="adapt-dialog-acts">
            <button type="submit" className="primary" disabled={!headingAsk.heading.place.trim()}>
              {t('Add the scene')}
            </button>
            <button type="button" className="ghost" onClick={() => setHeadingAsk(null)}>
              {t('Cancel')}
            </button>
          </div>
        </form>
      ) : null}
      {exporting ? <ExportDialog exported={Boolean(path)} onExport={(include) => void doExport(include)} onClose={() => setExporting(false)} /> : null}
    </div>
  );
}

/** The Breakdown: each novel scene's labelled items by kind, and what is still unhandled. */
function Breakdown({
  scenes,
  file,
  onShow,
  onLabel,
  onJump,
}: {
  scenes: ReturnType<typeof breakdown>;
  file: ProjectFile;
  onShow(elementId: string): void;
  onLabel(elementId: string, label: AdaptationLabel): void;
  onJump(elementId: string): void;
}) {
  const [openScene, setOpenScene] = useState<string | null>(scenes[0]?.unitId ?? null);
  return (
    <div className="adapt-breakdown">
      {scenes.map((scene) => {
        const kinds = [...new Set(scene.items.map((item) => item.kind))];
        const handled = new Set(scene.items.map((item) => item.novelElementId));
        const rest = file.beats
          .filter((beat) => (beat.unitId as string) === scene.unitId)
          .flatMap((beat) => beat.manuscript.elements)
          .filter((one) => one.text.trim().length > 0 && !handled.has(one.id as string));
        const isOpen = openScene === scene.unitId;
        return (
          <section key={scene.unitId} className="adapt-scene">
            <button type="button" className="adapt-scene-head" aria-expanded={isOpen} onClick={() => setOpenScene(isOpen ? null : scene.unitId)}>
              <span>{isOpen ? '▾' : '▸'}</span>
              <strong>{scene.title || t('Untitled scene')}</strong>
              <span className="muted small">
                {t('{handled} of {count} paragraphs handled', { handled: scene.paragraphs - scene.unhandled, count: scene.paragraphs })}
              </span>
            </button>
            {isOpen ? (
              <div className="adapt-scene-body">
                {kinds.map((kind) => (
                  <div key={kind} className="adapt-kind">
                    <h4>{t(KIND_NAMES[kind] ?? kind)}</h4>
                    <ul>
                      {scene.items
                        .filter((item) => item.kind === kind)
                        .map((item, index) => (
                          <li key={`${item.novelElementId}-${index}`}>
                            <button type="button" className="link" onClick={() => onShow(item.novelElementId)}>
                              {item.text.length > 120 ? `${item.text.slice(0, 120)}…` : item.text}
                            </button>
                            <span className="muted small"> · {kind === 'skipped' ? t('Skipped') : t('Sent')}</span>
                            {item.screenplayElementId ? (
                              <button type="button" className="ghost small" onClick={() => onJump(item.novelElementId)}>
                                {t('In the screenplay')}
                              </button>
                            ) : null}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
                {rest.length > 0 ? (
                  <div className="adapt-kind">
                    <h4>{t('Unhandled ({count})', { count: rest.length })}</h4>
                    <ul>
                      {rest.map((one) => (
                        <li key={one.id}>
                          <button type="button" className="link" onClick={() => onShow(one.id as string)}>
                            {one.text.length > 120 ? `${one.text.slice(0, 120)}…` : one.text}
                          </button>{' '}
                          <button type="button" className="ghost small" onClick={() => onLabel(one.id as string, 'description')}>
                            {t('Send as Description')}
                          </button>
                          <button type="button" className="ghost small" onClick={() => onLabel(one.id as string, 'skip')}>
                            {t('Skip')}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

/**
 * **A character's introduction** (the spec's own step): the passages around
 * their first appearance in the novel, the likeliest marked; the writer
 * confirms it, picks others, or selects the exact words, and it lands at
 * their first appearance in the screenplay as NAME (age).
 */
function IntroductionDialog({
  file,
  adaptationId,
  novelCharacterId,
  onUpdate,
  onClose,
}: {
  file: ProjectFile;
  adaptationId: string;
  novelCharacterId: string;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onClose(): void;
}) {
  const candidates = useMemo(() => introductionCandidates(file, novelCharacterId), [file, novelCharacterId]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(candidates.filter((one) => one.likeliest).map((one) => one.elementId)));
  const ranges = useRef(new Map<string, { start: number; end: number }>());
  const person = file.characters.find((one) => (one.id as string) === novelCharacterId);
  const place = () => {
    const pieces = candidates
      .filter((one) => chosen.has(one.elementId))
      .map((one) => {
        const range = ranges.current.get(one.elementId);
        return { elementId: one.elementId, ...(range && range.end > range.start ? range : { start: 0, end: one.text.length }) };
      });
    if (pieces.length > 0) onUpdate((current) => placeIntroduction(current, adaptationId, novelCharacterId, pieces));
    onClose();
  };
  return (
    <div className="adapt-dialog" role="dialog" aria-label={t('Introduce {name}', { name: person?.name ?? '' })}>
      <h3>{t('Introduce {name}', { name: person?.name ?? '' })}</h3>
      <p className="muted small">
        {t('The passage that introduces them in the novel is the most important description to bring across. Tick the passages to use, or select the exact words in one; it lands at their first appearance, with their name in capitals.')}
      </p>
      {candidates.length === 0 ? <p>{t('They are not named in the novel’s text.')}</p> : null}
      <ul className="adapt-candidates">
        {candidates.map((one) => (
          <li key={one.elementId} className={one.likeliest ? 'likeliest' : ''}>
            <label>
              <input
                type="checkbox"
                checked={chosen.has(one.elementId)}
                onChange={(event) => {
                  const next = new Set(chosen);
                  if (event.target.checked) next.add(one.elementId);
                  else next.delete(one.elementId);
                  setChosen(next);
                }}
              />
              {one.likeliest ? <span className="small"> {t('Likeliest introduction')}</span> : null}
            </label>
            <textarea
              readOnly
              value={one.text}
              rows={Math.min(8, Math.ceil(one.text.length / 90))}
              onSelect={(event) => {
                const box = event.currentTarget;
                ranges.current.set(one.elementId, { start: box.selectionStart, end: box.selectionEnd });
                if (box.selectionEnd > box.selectionStart) setChosen((current) => new Set(current).add(one.elementId));
              }}
            />
          </li>
        ))}
      </ul>
      <div className="adapt-dialog-acts">
        <button type="button" className="primary" disabled={chosen.size === 0} onClick={place}>
          {t('Place the introduction')}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t('Later')}
        </button>
        <button type="button" className="ghost" onClick={() => { onUpdate((current) => dismissIntroduction(current, adaptationId, novelCharacterId)); onClose(); }}>
          {t('No introduction')}
        </button>
      </div>
    </div>
  );
}

/**
 * The screenplay's characters and the novel's they come from: who needs an
 * introduction, and which novel character is played as which. Pointing two
 * novel characters at one screenplay character merges them; the novel's list
 * is never changed.
 */
function CharactersDialog({
  file,
  adaptationId,
  onUpdate,
  onIntroduce,
  onClose,
}: {
  file: ProjectFile;
  adaptationId: string;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onIntroduce(novelCharacterId: string): void;
  onClose(): void;
}) {
  const adaptation = adaptationOf(file, adaptationId)!;
  const draft = draftOf(adaptation);
  return (
    <div className="adapt-dialog" role="dialog" aria-label={t('Characters')}>
      <h3>{t('Characters')}</h3>
      <p className="muted small">{t('The screenplay keeps its own list, made from the novel’s as characters are used. Rename them in the screenplay as you like; to merge, play one novel character as another’s screenplay character.')}</p>
      <table className="adapt-cast">
        <thead>
          <tr>
            <th>{t('In the novel')}</th>
            <th>{t('In the screenplay')}</th>
            <th>{t('Introduction')}</th>
          </tr>
        </thead>
        <tbody>
          {adaptation.characterLinks.map((link) => {
            const novelPerson = file.characters.find((one) => (one.id as string) === link.novelCharacterId);
            return (
              <tr key={link.id}>
                <td>{novelPerson?.name ?? t('(gone)')}</td>
                <td>
                  <select
                    aria-label={t('Played as')}
                    value={link.screenplayCharacterId}
                    onChange={(event) => onUpdate((current) => linkCharacter(current, adaptationId, link.novelCharacterId, event.target.value))}
                  >
                    {draft.characters.map((one) => (
                      <option key={one.id} value={one.id}>
                        {one.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {link.introductionStatus === 'done' ? t('Introduced') : link.introductionStatus === 'dismissed' ? t('None') : t('Needs introduction')}
                  {link.introductionStatus !== 'done' ? (
                    <button type="button" className="ghost small" onClick={() => onIntroduce(link.novelCharacterId)}>
                      {t('Introduce…')}
                    </button>
                  ) : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {adaptation.characterLinks.length === 0 ? <p>{t('No one has been sent to the screenplay yet.')}</p> : null}
      <div className="adapt-dialog-acts">
        <button type="button" className="ghost" onClick={onClose}>
          {t('Close')}
        </button>
      </div>
    </div>
  );
}

/** Export to a linked screenplay file, with the Outliner and Sculptor, and Research, ticked by default. */
function ExportDialog({ exported, onExport, onClose }: { exported: boolean; onExport(include: { research: boolean; outlineAndSculptor: boolean }): void; onClose(): void }) {
  const [research, setResearch] = useState(true);
  const [outlineAndSculptor, setOutlineAndSculptor] = useState(true);
  return (
    <div className="adapt-dialog" role="dialog" aria-label={t('Export screenplay')}>
      <h3>{t('Export screenplay')}</h3>
      <p className="muted small">
        {exported
          ? t('The screenplay already has its file, and everything sent goes into it. Export again to put it somewhere else.')
          : t('Saves the screenplay as a file of its own that opens in Screenwriting, linked to this novel. Everything you send afterwards goes into the same file.')}
      </p>
      <label>
        <input type="checkbox" checked={outlineAndSculptor} onChange={(event) => setOutlineAndSculptor(event.target.checked)} /> {t('The Outliner and the Sculptor')}
      </label>
      <label>
        <input type="checkbox" checked={research} onChange={(event) => setResearch(event.target.checked)} /> {t('Research')}
      </label>
      <div className="adapt-dialog-acts">
        <button type="button" className="primary" onClick={() => onExport({ research, outlineAndSculptor })}>
          {t('Choose where to save…')}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  );
}

/**
 * **Who is speaking?** (from Ken: highlight dialogue, press Dialogue, and it
 * asks what the character is, with a list, as a screenplay does). The novel's
 * characters and the screenplay's own, the likeliest first-marked from the
 * dialogue rules, and a new name typed at the end (made in the screenplay
 * alone; nothing goes back to the novel).
 */
function SpeakerPicker({
  file,
  adaptationId,
  selection,
  people,
  screenplayOnly,
  onPick,
  onNew,
  onClose,
}: {
  file: ProjectFile;
  adaptationId: string;
  selection: Selection;
  people: { value: string; name: string }[];
  screenplayOnly: { value: string; name: string }[];
  onPick(value: string): void;
  onNew(name: string): void;
  onClose(): void;
}) {
  const likely = useMemo(() => {
    const adaptation = adaptationOf(file, adaptationId);
    if (!adaptation) return null;
    const lines = detectDialogue(file, adaptation, { elementIds: new Set([selection.elementId]) });
    return lines.find((line) => line.start <= selection.end && line.end >= selection.start)?.speakerId ?? null;
  }, [file, adaptationId, selection]);
  const [typed, setTyped] = useState('');
  const all = [...people, ...screenplayOnly];
  const match = typed.trim() ? all.filter((one) => one.name.toLowerCase().includes(typed.trim().toLowerCase())) : all;
  return (
    <form
      className="adapt-dialog speaker-picker"
      role="dialog"
      aria-label={t('Who is speaking?')}
      onSubmit={(event) => {
        event.preventDefault();
        const exact = all.find((one) => one.name.toLowerCase() === typed.trim().toLowerCase());
        if (exact) onPick(exact.value);
        else if (match.length === 1 && typed.trim()) onPick(match[0]!.value);
        else if (typed.trim()) onNew(typed.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <h3>{t('Who is speaking?')}</h3>
      <p className="muted small">{selection.text.length > 90 ? `${selection.text.slice(0, 90)}…` : selection.text}</p>
      <input autoFocus aria-label={t('Character name')} placeholder={t('Type to find a character, or a new name')} value={typed} onChange={(event) => setTyped(event.target.value)} />
      <ul className="speaker-list">
        {match.map((one) => (
          <li key={one.value}>
            <button type="button" className={one.value === likely ? 'speaker-option likely' : 'speaker-option'} onClick={() => onPick(one.value)}>
              {one.name.toUpperCase()}
              {one.value === likely ? <span className="muted small"> · {t('likeliest')}</span> : null}
              {one.value.startsWith('s:') ? <span className="muted small"> · {t('screenplay only')}</span> : null}
            </button>
          </li>
        ))}
      </ul>
      {typed.trim() && !all.some((one) => one.name.toLowerCase() === typed.trim().toLowerCase()) ? (
        <button type="button" className="ghost" onClick={() => onNew(typed.trim())}>
          {t('New character: {name}', { name: typed.trim().toUpperCase() })}
        </button>
      ) : null}
      <div className="adapt-dialog-acts">
        <button type="button" className="ghost" onClick={onClose}>
          {t('Cancel')}
        </button>
      </div>
    </form>
  );
}
