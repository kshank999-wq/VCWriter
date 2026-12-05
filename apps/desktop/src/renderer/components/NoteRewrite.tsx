import { t, useLanguage } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  isWordProcessor,
  markResearchUsed,
  noteBeatIds,
  outlineFolders,
  placeKey,
  placeNoteOnTrack,
  placeNow,
  placeOf,
  setNoteRewrite,
  updateResearchItem,
  textToPlace,
  type BeatId,
  type ProjectFile,
  type ResearchItem,
} from '@vcwriter/domain';
import { useModal } from '../use-modal';
import { documentCommands } from '../document/document-commands';

/**
 * The rewrite screen (addendum 28 §7).
 *
 * From Ken: *double click it and it brings up a rewrite screen like the beat
 * screen with a side split showing you the original note so you can cut and
 * paste or rewrite and you can place that on the track.*
 *
 * The original on the left, as it was caught and never changed here — select
 * from it, copy it across, or bring the whole of it over to start from. The
 * rewrite on the right, saved as you type onto the note. **Place on the
 * track** puts the rewrite (or the note, if nothing has been rewritten) into a
 * beat where the note is filed, and from then on the note reads used.
 *
 * **In a word processor it is Place on page** (from Ken: *this is a word
 * processor*). A document has no track, so the words go into the open
 * document where the cursor was left, the note reads used, and the rewrite
 * and Research close so the writer is back on the page to shape it.
 */
export function NoteRewrite({
  file,
  item,
  currentBeatId,
  onClose,
  onUpdate,
  onGoToBeat,
  addTo,
  onPlacedOnPage,
  placeLabel,
  onPlaceText,
}: {
  file: ProjectFile;
  item: ResearchItem | null;
  currentBeatId: BeatId | null;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  onGoToBeat?(beatId: BeatId): void;
  /**
   * Adding the rewrite to the outline, from the Outliner (addendum 28 §9): the
   * row it goes under and the kinds it can be added as. The note is archived.
   */
  addTo?: { under: string; choices: ReadonlyArray<{ kind: string; label: string }>; onAdd(kind: string): void } | null;
  /** After a note goes onto the page in a word processor: back to the page. */
  onPlacedOnPage?(): void;
  /**
   * What the place button says when the note was opened from a part of the
   * outline (from Ken: *rewrite it, and then you can add it as a beat*):
   * "Add as beat in 1.2 The cemetery". It does what Place on the track does —
   * a new beat in the part the note is filed under.
   */
  placeLabel?: string;
  /**
   * Opened from a beat or subsection's writing screen (from Ken): the button
   * in the corner says **Place text** and puts the rewrite into the writing
   * where the cursor was, as a block. The screen does the placing.
   */
  onPlaceText?(item: ResearchItem): string | null;
}) {
  useLanguage();
  const dialog = useModal(item !== null);
  const original = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [said, setSaid] = useState<string | null>(null);

  useEffect(() => {
    setSaid(null);
    if (item) box.current?.focus();
  }, [item?.id]);

  const where = useMemo(() => {
    if (!item) return null;
    const place = placeNow(file, placeOf(item.place));
    if (!place) return null;
    const folder = outlineFolders(file).find((one) => one.key === placeKey(place));
    return folder ? `${folder.number ? `${folder.number} ` : ''}${folder.title}` : null;
  }, [file, item]);

  if (!item) return null;

  const page = isWordProcessor(file.project.format);
  const beats = noteBeatIds(file, item);
  const used = page ? item.usage === 'used' : beats.length > 0;
  const lastBeat = beats.length > 0 ? file.beats.find((beat) => beat.id === beats[beats.length - 1]) : undefined;
  const unit = lastBeat ? file.units.find((one) => one.id === lastBeat.unitId) : undefined;

  const write = (text: string) => onUpdate((current) => setNoteRewrite(current, item.id, text));

  /** Bring what is selected in the original over, or all of it. */
  const bring = () => {
    const selection = window.getSelection();
    const picked =
      selection && original.current && selection.rangeCount > 0 && original.current.contains(selection.anchorNode)
        ? selection.toString().trim()
        : '';
    const piece = picked || item.body.trim();
    if (!piece) return;
    const field = box.current;
    const now = item.rewrite;
    if (field && document.activeElement === field) {
      const start = field.selectionStart;
      const end = field.selectionEnd;
      write(now.slice(0, start) + piece + now.slice(end));
    } else {
      write(now.trim() ? `${now.replace(/\s+$/, '')}\n\n${piece}` : piece);
    }
  };

  const placeOnPage = () => {
    const text = textToPlace(item);
    const commands = documentCommands.current;
    if (!text || !commands || !commands.insertText(text)) {
      setSaid(t('Open the document to place this on its page.'));
      return;
    }
    onUpdate((current) =>
      current.researchItems.some((one) => one.id === item.id) ? markResearchUsed(current, { itemId: item.id }) : current,
    );
    onClose();
    onPlacedOnPage?.();
  };

  const place = () => {
    if (onPlaceText) {
      const why = onPlaceText(item);
      if (why) {
        setSaid(why);
        return;
      }
      onClose();
      return;
    }
    if (page) {
      placeOnPage();
      return;
    }
    // Worked out before the updater runs, so StrictMode's second run cannot
    // place it twice.
    const result = placeNoteOnTrack(file, item.id, { afterBeatId: currentBeatId });
    if (!result.ok) {
      setSaid(result.why);
      return;
    }
    onUpdate(() => result.file);
    const into = result.file.units.find((one) => one.id === result.unitId);
    setSaid(!into ? t('On the track.') : into.title ? t('On the track in {title}.', { title: into.title }) : t('On the track in its section.'));
  };

  return (
    <dialog ref={dialog} className="note-rewrite" aria-label={t('Rewrite {title}', { title: item.title })} onClose={onClose} onCancel={onClose}>
      <header className="note-rewrite-head">
        {/* The title is retyped here too (from Ken: *a lot of times it's
            dictated in and it's wrong, or misspelled*). Saved as typed. */}
        <input
          className="note-rewrite-title"
          aria-label={t('Title')}
          value={item.title}
          placeholder={t('Untitled note')}
          spellCheck
          onChange={(event) => onUpdate((current) => updateResearchItem(current, item.id, { title: event.target.value }))}
        />
        <span className="muted small">{addTo ? t('Sorted into {place}', { place: addTo.under }) : where ? t('Filed under {place}', { place: where }) : page ? t('In Research') : t('Not in a chapter yet')}</span>
        <span className={`note-rewrite-state${used ? ' used' : ''}`}>
          {used ? (
            <>
              <span className="used-x" aria-hidden="true">
                ✕
              </span>{' '}
              {page ? t('Placed on the page') : `${t('Used in the book')}${unit ? ` · ${unit.title}` : ''}`}
            </>
          ) : (
            t('Not used yet')
          )}
        </span>
        <span className="muted small">{t('✓ Saved as you type')}</span>
        <button type="button" className="ghost" aria-label={t('Close the rewrite')} onClick={onClose}>
          ×
        </button>
      </header>

      <div className="note-rewrite-split">
        <section className="note-rewrite-pane" aria-label={t('The original note')}>
          <header>
            <h4>{t('Original')}</h4>
            <button type="button" className="ghost small" onClick={bring} title={t('Bring the selected words across, or all of it')}>
              {t('Bring across →')}
            </button>
          </header>
          <div ref={original} className="note-rewrite-original" tabIndex={0}>
            {item.body.trim() ? item.body : <span className="muted">{t('This note has no words, only its title.')}</span>}
          </div>
        </section>

        <section className="note-rewrite-pane" aria-label={t('The rewrite')}>
          <header>
            <h4>{t('Rewrite')}</h4>
            {!item.rewrite.trim() && item.body.trim() ? (
              <button type="button" className="ghost small" onClick={() => write(item.body)}>
                {t('Start from the original')}
              </button>
            ) : null}
          </header>
          <textarea
            ref={box}
            className="note-rewrite-box"
            aria-label={t('Your rewrite')}
            placeholder={t('Rewrite it here — or cut and paste from the original. A blank line starts a new paragraph.')}
            value={item.rewrite}
            onChange={(event) => write(event.target.value)}
          />
        </section>
      </div>

      <footer className="note-rewrite-foot">
        {said ? <span className="small" role="status">{said}</span> : <span className="muted small">{textToPlace(item) ? '' : t('Nothing written to place yet.')}</span>}
        <span className="note-rewrite-actions">
          {!page && used && lastBeat && onGoToBeat ? (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                onGoToBeat(lastBeat.id);
                onClose();
              }}
            >
              {t('Go to it on the track')}
            </button>
          ) : null}
          {addTo
            ? addTo.choices.map((choice) => (
                <button
                  key={choice.kind}
                  type="button"
                  disabled={!textToPlace(item)}
                  title={t('Add it under {under} as {label}. The note goes to the archive.', { under: addTo.under, label: choice.label.toLowerCase() })}
                  onClick={() => {
                    addTo.onAdd(choice.kind);
                    onClose();
                  }}
                >
                  {t('Add as {label}', { label: choice.label.toLowerCase() })}
                </button>
              ))
            : null}
          <button
            type="button"
            className={addTo ? 'ghost' : undefined}
            onClick={place}
            disabled={!textToPlace(item)}
            title={page ? t('Put it into the document where your cursor is') : undefined}
          >
            {onPlaceText
              ? used
                ? t('Place text again')
                : t('Place text')
              : page
              ? used
                ? t('Place on page again')
                : t('Place on page')
              : placeLabel
                ? used
                  ? t('{label} again', { label: placeLabel })
                  : placeLabel
                : used
                  ? t('Place on the track again')
                  : t('Place on the track')}
          </button>
        </span>
      </footer>
    </dialog>
  );
}
