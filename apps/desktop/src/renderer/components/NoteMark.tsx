import { t, useLanguage } from '../i18n';

/**
 * **N, for a note** (from Ken, 6 December: *there also needs to be a
 * differentiation between the outline points and the notes … put some type of
 * symbol, an N or something next to it. And if it hasn't been used, it's
 * yellow. Once it's used, then it turns green*).
 *
 * One mark wherever a note stands beside the outline's own rows: in Research's
 * outline, in its sorted cards, and in the notes beside a page.
 */
export function NoteMark({ used }: { used: boolean }) {
  useLanguage();
  return (
    <span
      className={`note-mark${used ? ' used' : ' waiting'}`}
      role="img"
      aria-label={used ? t('Note, used') : t('Note, not used yet')}
      title={used ? t('A note, used in the book') : t('A note, not used yet')}
    >
      N
    </span>
  );
}
