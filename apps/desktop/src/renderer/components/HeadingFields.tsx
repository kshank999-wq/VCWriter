import { SETTINGS, TIMES, formatSceneHeading, type SceneHeading } from '@vcwriter/domain';
import { t } from '../i18n';

/**
 * **A scene heading in its parts** (from Ken: the adaptation's headings *need
 * to be divided into interior, exterior, etc., and then the heading, and then
 * day, night … those drop-down boxes*): INT./EXT., the place, the time, and
 * the line they make. The same three the scene dialog and the track's scene
 * boxes read, so what is built here shows up there.
 */
export function HeadingFields({ value, onChange, autoFocus = false }: { value: SceneHeading; onChange(next: SceneHeading): void; autoFocus?: boolean }) {
  return (
    <span className="heading-fields">
      <select aria-label={t('Interior or exterior')} value={value.setting} onChange={(event) => onChange({ ...value, setting: event.target.value })}>
        {SETTINGS.map((one) => (
          <option key={one} value={one}>
            {one}
          </option>
        ))}
      </select>
      <input
        aria-label={t('Place')}
        placeholder={t('PLACE')}
        value={value.place}
        autoFocus={autoFocus}
        onChange={(event) => onChange({ ...value, place: event.target.value.toUpperCase() })}
      />
      <select aria-label={t('Time of day')} value={value.time} onChange={(event) => onChange({ ...value, time: event.target.value })}>
        <option value="">{t('(no time)')}</option>
        {TIMES.map((one) => (
          <option key={one} value={one}>
            {one}
          </option>
        ))}
      </select>
      <span className="heading-preview muted small" aria-label={t('The heading')}>
        {formatSceneHeading(value) || '—'}
      </span>
    </span>
  );
}

/** A place out of the novel's words: capitals, without the sentence's closing stop. */
export const placeFromWords = (words: string): string =>
  words
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(the\s+)?/i, (lead) => lead)
    .replace(/[.,;:!?…]+$/, '')
    .toUpperCase();
