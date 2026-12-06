import { N_, t } from '../i18n';
import { useMemo, useRef, useState } from 'react';
import {
  MARKER_NUMBERINGS,
  MAX_CHAPTER_IMAGE_BYTES,
  chapterLeafContent,
  chapterPageStyleOf,
  chapterSheetVars,
  bookFaceOf,
  hasChapterPages,
  markerNumbering,
  placedMarkers,
  removeMarker,
  setChapterPage,
  updateMarker,
  type MarkerNumbering,
  type ProjectFile,
  type StoryMarkerId,
  type StoryMarkerKind,
} from '@vcwriter/domain';
import { useModal } from '../use-modal';
import { ChapterLeaf } from './Paper';
import { PICTURE_ACCEPT } from '../read-picture';

interface MarkerDialogProps {
  file: ProjectFile;
  markerId: StoryMarkerId | null;
  onClose(): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
}

const KINDS: ReadonlyArray<{ value: StoryMarkerKind; label: string }> = [
  { value: 'act', label: N_('Act') },
  { value: 'chapter', label: N_('Chapter') },
  { value: 'part', label: N_('Part') },
  { value: 'sequence', label: N_('Sequence') },
  { value: 'note', label: N_('Just a note') },
];

/**
 * A marker, opened from the timeline (addendum 02 §11).
 *
 * What is in here depends on what the project is. A **novel** or a **short
 * story** puts a leaf between its chapters, so this is where that page is
 * designed: which of the number, the name, an epigraph and a device it
 * carries, and how it sits on the paper. A **screenplay** prints no such
 * thing between its acts, so instead of a page to design it has a place to
 * write down what this point in the story is for.
 *
 * The numbering is the project's, not this marker's — a book whose chapters
 * are numbered three different ways is not a book — so changing it here
 * changes every marker at once, and says so.
 */
export function MarkerDialog({ file, markerId, onClose, onUpdate }: MarkerDialogProps) {
  const placed = useMemo(
    () => (markerId ? placedMarkers(file).find((candidate) => candidate.marker.id === markerId) : undefined),
    [file, markerId],
  );
  const dialog = useModal(Boolean(placed));

  return (
    <dialog ref={dialog} className="track-dialog marker-dialog" aria-label={t('Marker')} onClose={onClose}>
      {placed ? <Body file={file} placed={placed} onClose={onClose} onUpdate={onUpdate} /> : null}
    </dialog>
  );
}

function Body({
  file,
  placed,
  onClose,
  onUpdate,
}: {
  file: ProjectFile;
  placed: NonNullable<ReturnType<typeof placedMarkers>[number]>;
  onClose(): void;
  onUpdate: MarkerDialogProps['onUpdate'];
}) {
  const marker = placed.marker;
  const leaves = hasChapterPages(file.project.format);
  const numbering = markerNumbering(file);
  const [imageError, setImageError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const artPicker = useRef<HTMLInputElement>(null);

  const patchPage = (patch: Parameters<typeof setChapterPage>[2]) =>
    onUpdate((current) => setChapterPage(current, marker.id, patch));

  /**
   * A device for the chapter page, held in the document as a data URL. The
   * project is a text file that syncs, so this is deliberately small: a
   * printer's ornament or a small illustration, not a photograph.
   */
  const chooseImage = (fileList: FileList | null, as: 'device' | 'full_page' = 'device') => {
    const picked = fileList?.[0];
    if (!picked) return;
    if (picked.size > MAX_CHAPTER_IMAGE_BYTES) {
      setImageError(t('That is {picked}MB. A chapter page holds up to 5MB.', { picked: (picked.size / (1024 * 1024)).toFixed(1) }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageError(null);
      // Full-page art fills the page and makes this chapter's template say so.
      if (as === 'full_page') patchPage({ image: { dataUrl: String(reader.result), name: picked.name, width: 100 }, template: 'full_page' });
      else patchPage({ image: { dataUrl: String(reader.result), name: picked.name, width: 40 } });
    };
    reader.onerror = () => setImageError(t('That file could not be read.'));
    reader.readAsDataURL(picked);
  };

  // Resolved against the book: the template may be the book's and the
  // picture may be the library's (addendum 19 §7).
  const preview = chapterLeafContent(file, placed);

  return (
    <>
      <header className="track-dialog-title marker-dialog-title">
        <span className="muted">{placed.label}</span>
        <input
          className="bar-title"
          aria-label={t('Marker name')}
          placeholder={leaves ? t('Name this chapter') : t('Name this act')}
          value={marker.title}
          onChange={(event) => onUpdate((current) => updateMarker(current, marker.id, { title: event.target.value }))}
        />
        <select
          aria-label={t('Marker kind')}
          value={marker.kind}
          onChange={(event) =>
            onUpdate((current) => updateMarker(current, marker.id, { kind: event.target.value as StoryMarkerKind }))
          }
        >
          {KINDS.map((kind) => (
            <option key={kind.value} value={kind.value}>
              {t(kind.label)}
            </option>
          ))}
        </select>
        <button type="button" className="ghost" aria-label={t('Close')} onClick={onClose}>
          ×
        </button>
      </header>

      <div className="marker-dialog-body">
        <div className="marker-dialog-main">
          <label className="field">
            {t('Numbering')}
            <select
              aria-label={t('Numbering')}
              value={numbering}
              onChange={(event) =>
                onUpdate((current) => ({
                  ...current,
                  settings: { ...current.settings, markerNumbering: event.target.value as MarkerNumbering },
                }))
              }
            >
              {MARKER_NUMBERINGS.map((scheme) => (
                <option key={scheme.value} value={scheme.value}>
                  {t(scheme.label)}
                  {scheme.example ? ` — ${scheme.example}` : ''}
                </option>
              ))}
            </select>
          </label>
          {numbering === 'symbol' ? (
            <label className="field">
              {t('Symbol')}
              <input
                aria-label={t('Symbol')}
                value={file.settings.markerSymbol}
                onChange={(event) =>
                  onUpdate((current) => ({
                    ...current,
                    settings: { ...current.settings, markerSymbol: event.target.value },
                  }))
                }
              />
            </label>
          ) : null}
          <p className="muted">{t('Numbering is the whole project’s: every marker counts the same way.')}</p>

          {leaves ? (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  aria-label={t('Give this chapter a page of its own')}
                  checked={marker.page.include}
                  onChange={(event) => patchPage({ include: event.target.checked })}
                />
                <span>{t('Give this chapter a page of its own')}</span>
              </label>

              <fieldset className="marker-page-fields" disabled={!marker.page.include}>
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label={t('Show the number')}
                    checked={marker.page.showNumber}
                    onChange={(event) => patchPage({ showNumber: event.target.checked })}
                  />
                  <span>{t('Show the number')}</span>
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    aria-label={t('Show the name')}
                    checked={marker.page.showTitle}
                    onChange={(event) => patchPage({ showTitle: event.target.checked })}
                  />
                  <span>{t('Show the name')}</span>
                </label>
                <label className="field">
                  {t('Epigraph')}
                  <textarea
                    aria-label={t('Epigraph')}
                    rows={4}
                    placeholder={t('A line under the title: a quotation, a date, a place')}
                    value={marker.page.epigraph}
                    onChange={(event) => patchPage({ epigraph: event.target.value })}
                  />
                </label>
                <label className="field">
                  {t('On the page')}
                  <select
                    aria-label={t('Alignment')}
                    value={marker.page.align}
                    onChange={(event) => patchPage({ align: event.target.value as 'left' | 'center' })}
                  >
                    <option value="center">{t('Centred')}</option>
                    <option value="left">{t('Ranged left')}</option>
                  </select>
                </label>

                <div className="marker-device">
                  <input
                    ref={picker}
                    type="file"
                    accept={PICTURE_ACCEPT}
                    aria-label={t('Graphic')}
                    hidden
                    onChange={(event) => chooseImage(event.target.files)}
                  />
                  <button type="button" className="ghost" onClick={() => picker.current?.click()}>
                    {marker.page.image ? t('Change the graphic') : t('Add a graphic')}
                  </button>
                  {/* The page as a piece of art, brought in whole (addendum 19 §7). */}
                  <input
                    ref={artPicker}
                    type="file"
                    accept={PICTURE_ACCEPT}
                    aria-label={t('Full page art file')}
                    hidden
                    onChange={(event) => {
                      chooseImage(event.target.files, 'full_page');
                      event.target.value = '';
                    }}
                  />
                  <button type="button" className="ghost" title={t('A picture that is the whole page, edge to edge')} onClick={() => artPicker.current?.click()}>
                    {t('Import full page art…')}
                  </button>
                  {marker.page.image ? (
                    <>
                      <button type="button" className="ghost danger" onClick={() => patchPage({ image: null })}>
                        {t('Remove')}
                      </button>
                      <label className="field">
                        {t('How wide')}
                        <input
                          type="range"
                          min={5}
                          max={100}
                          aria-label={t('Graphic width')}
                          value={marker.page.image.width}
                          onChange={(event) =>
                            patchPage({
                              image: { ...marker.page.image!, width: Number(event.target.value) },
                            })
                          }
                        />
                      </label>
                    </>
                  ) : null}
                  {imageError ? (
                    <p className="error" role="alert">
                      {imageError}
                    </p>
                  ) : null}
                </div>
              </fieldset>
            </>
          ) : (
            <label className="field">
              {t('Notes')}
              {/* A script prints no leaf between its acts, so what a marker
                  carries here is what the writer wants to remember about
                  this point in the story. */}
              <textarea
                aria-label={t('Notes')}
                rows={12}
                placeholder={t('What this act is for, what has to land in it, what it costs')}
                value={marker.notes}
                onChange={(event) => onUpdate((current) => updateMarker(current, marker.id, { notes: event.target.value }))}
              />
            </label>
          )}

          <button
            type="button"
            className="ghost danger marker-remove"
            onClick={() => {
              onUpdate((current) => removeMarker(current, marker.id));
              onClose();
            }}
          >
            {t('Remove this marker')}
          </button>
        </div>

        {leaves ? (
          <aside className="marker-page-preview" aria-label={t('The page')}>
            {/* The same component the preview and the printed page draw, in
                the book's own type — a second copy of this markup was a second
                answer to *what will it look like*. */}
            <div className="chapter-leaf-sheet" style={chapterSheetVars(file, chapterPageStyleOf(file)) as React.CSSProperties}>
              {marker.page.include ? (
                <ChapterLeaf chapter={preview} style={chapterPageStyleOf(file)} face={bookFaceOf(file)} />
              ) : (
                <p className="muted">{t('This chapter runs straight on from the last one.')}</p>
              )}
            </div>
          </aside>
        ) : null}
      </div>
    </>
  );
}
