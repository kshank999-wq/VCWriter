import { useCallback, useEffect, useState } from 'react';
import { packIsNewer, translationTemplate, type LanguagePackInfo, type PackCatalogEntry } from '@vcwriter/domain';
import { ES } from '../i18n/es';
import { BUNDLED_SPANISH, N_, currentLanguage, forgetPack, languageOf, localeTag, packFor, t, takePack, useLanguage } from '../i18n';

/**
 * What the main process says when a pack cannot be had, marked so a pack can
 * say it too: the messages come over the bridge in English and are shown
 * through `t()`.
 */
export const PACK_TROUBLE = [
  N_('vc-writer.com could not be reached. The languages already here still work.'),
  N_('vc-writer.com could not be reached. Try again when the connection is back.'),
  N_('That file is not a language pack: it is not JSON.'),
  N_('English is built in; it is not a pack.'),
] as const;

/** Every phrase the program says: the English side of every pack. */
const ENGLISH = Object.keys(ES);

const percent = (share: number | null | undefined): string =>
  share == null ? '' : new Intl.NumberFormat(localeTag(currentLanguage()), { style: 'percent', maximumFractionDigits: 0 }).format(share);

/**
 * **More languages** (addendum 49 §13). English and Spanish come with the
 * program; any other language is a pack from vc-writer.com, or a file a
 * translator hands over. A pack is phrases and nothing else, checked before it
 * is kept, so loading one cannot run anything or break a screen.
 *
 * Absent where the host keeps no packs.
 */
export function LanguagePacks({ open }: { open: boolean }) {
  useLanguage();
  const bridge = window.vcwriter?.languagePacks;
  const [installed, setInstalled] = useState<LanguagePackInfo[]>([]);
  const [offered, setOffered] = useState<PackCatalogEntry[] | null>(null);
  const [offline, setOffline] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!bridge) return;
    const listed = await bridge.list();
    if (listed.ok && listed.data) setInstalled(listed.data);
    const catalog = await bridge.catalog();
    if (catalog.ok && catalog.data) {
      setOffered(catalog.data.packs);
      setOffline(null);
    } else {
      setOffered(null);
      setOffline(catalog.error ?? null);
    }
  }, [bridge]);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  if (!bridge) return null;

  /** Put a kept pack to use at once, without a restart. */
  const use = async (id: string): Promise<void> => {
    const read = await bridge.read(id);
    if (read.ok && read.data) takePack(read.data);
  };

  const download = async (entry: PackCatalogEntry) => {
    setBusy(entry.id);
    setSaid(null);
    const result = await bridge.download(entry.id);
    setBusy(null);
    if (!result.ok || !result.data) {
      setSaid(t(result.error ?? 'That language could not be downloaded.'));
      return;
    }
    await use(entry.id);
    setSaid(t('{name} is ready. Choose it above.', { name: entry.name }));
    void refresh();
  };

  const remove = async (info: LanguagePackInfo) => {
    setBusy(info.id);
    const result = await bridge.remove(info.id);
    setBusy(null);
    if (!result.ok) {
      setSaid(t(result.error ?? 'That language could not be removed.'));
      return;
    }
    forgetPack(info.id);
    setSaid(
      info.id === BUNDLED_SPANISH.id
        ? t('The downloaded Spanish is gone; the Spanish that came with VC Writer is back.')
        : t('{name} is removed.', { name: info.name }),
    );
    void refresh();
  };

  const loadFile = async () => {
    setSaid(null);
    const result = await bridge.importFile();
    if (!result.ok || !result.data) {
      if (result.error && result.error !== 'Cancelled') setSaid(t(result.error));
      return;
    }
    await use(result.data.info.id);
    const { info, dropped } = result.data;
    setSaid(
      dropped === 0
        ? t('{name} is loaded: {count} phrases.', { name: info.name, count: info.phrases })
        : dropped === 1
          ? t('{name} is loaded: {count} phrases. One phrase did not match its English and shows in English.', { name: info.name, count: info.phrases })
          : t('{name} is loaded: {count} phrases. {dropped} phrases did not match their English and show in English.', {
              name: info.name,
              count: info.phrases,
              dropped,
            }),
    );
    void refresh();
  };

  /**
   * The file a translator starts from: every phrase, with the language now
   * chosen filled in where it has one, so correcting a pack is as easy as
   * making one.
   */
  const exportTemplate = async () => {
    setSaid(null);
    const id = currentLanguage();
    const language = id === 'en' ? null : languageOf(id);
    const base = language
      ? { ...language, phrases: { ...packFor(id) } }
      : { id: 'xx', name: 'New language', englishName: 'New language', locale: 'xx', direction: 'ltr' as const };
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    const template = translationTemplate(ENGLISH, base, today);
    const result = await bridge.exportTemplate({ json: `${JSON.stringify(template, null, 2)}\n`, name: `vc-writer-${base.id}.json` });
    if (!result.ok || !result.data) {
      if (result.error && result.error !== 'Cancelled') setSaid(t(result.error));
      return;
    }
    setSaid(t('Saved {count} phrases to translate in {path}.', { count: ENGLISH.length, path: result.data.path }));
  };

  const have = new Map(installed.map((one) => [one.id, one]));
  const coverageOf = (info: { phrases: number; coverage: number | null }) => info.coverage ?? Math.min(1, info.phrases / ENGLISH.length);

  return (
    <div className="language-packs">
      {installed.length > 0 ? (
        <>
          <h4>{t('Installed languages')}</h4>
          <ul className="pack-list">
            {installed.map((info) => (
              <li key={info.id}>
                <span>
                  <strong>{info.name}</strong> <span className="muted">{info.englishName}</span>
                </span>
                <span className="muted small">
                  {t('Version {version} · {share} of the program', { version: info.version, share: percent(coverageOf(info)) })}
                </span>
                <button type="button" disabled={busy !== null} onClick={() => void remove(info)}>
                  {t('Remove')}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h4>{t('More languages from vc-writer.com')}</h4>
      {offered === null ? (
        <p className="muted small">{offline ? t(offline) : t('Looking…')}</p>
      ) : (
        <ul className="pack-list">
          {offered.map((entry) => {
            const kept = have.get(entry.id);
            const builtIn = entry.id === BUNDLED_SPANISH.id && !kept ? BUNDLED_SPANISH : null;
            const newer = packIsNewer(entry, kept ?? builtIn);
            return (
              <li key={entry.id}>
                <span>
                  <strong>{entry.name}</strong> <span className="muted">{entry.englishName}</span>
                </span>
                <span className="muted small">
                  {entry.direction === 'rtl' ? t('Right to left') + ' · ' : ''}
                  {t('Version {version} · {share} of the program', { version: entry.version, share: percent(coverageOf(entry)) })}
                </span>
                {newer ? (
                  <button type="button" disabled={busy !== null} onClick={() => void download(entry)}>
                    {busy === entry.id ? t('Downloading…') : kept || builtIn ? t('Update') : t('Download')}
                  </button>
                ) : (
                  <span className="muted small">{t('Up to date')}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="pack-actions">
        <button type="button" onClick={() => void loadFile()}>
          {t('Load a pack from a file…')}
        </button>
        <button type="button" onClick={() => void exportTemplate()}>
          {t('Export phrases for translation…')}
        </button>
      </div>
      <p className="muted small">
        {t('A translator fills in the exported file and loads it back here. A phrase left empty shows in English.')}
      </p>
      {said ? (
        <p className="notice" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}
