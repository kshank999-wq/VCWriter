import { formatName, type ProjectFormat } from '@vcwriter/domain';
import { t, useLanguage } from '../i18n';
import { useModal } from '../use-modal';
import { SAMPLES, type Sample } from '../samples';

/**
 * **Open a sample project, from the menus** (from Ken, December 2026: *that
 * needs to be available to people in the help menu … or maybe in the file
 * menu, say open sample project, and so they can see how everything works*).
 * The home screen's list, reachable with a project open: File ▸ Open a sample
 * project… and Help ▸ Open a sample project…. The sample for the kind of
 * project that is open comes first. Each opens as a new project of the
 * writer's own; the one open now is saved and stays as it is.
 */
export function SampleDialog({
  open,
  format,
  onPick,
  onClose,
}: {
  open: boolean;
  format: ProjectFormat | null;
  onPick(sample: Sample): void;
  onClose(): void;
}) {
  useLanguage();
  const dialog = useModal(open);
  const ordered = [...SAMPLES.filter((one) => one.format === format), ...SAMPLES.filter((one) => one.format !== format)];
  return (
    <dialog ref={dialog} className="feedback-dialog sample-dialog" aria-label={t('Open a sample project')} onClose={onClose}>
      <header>
        <h2>{t('Open a sample project')}</h2>
        <button type="button" className="ghost" aria-label={t('Close')} onClick={onClose}>
          ×
        </button>
      </header>
      <p className="muted small">
        {t('One for each kind of project, from public-domain classics and a few written for VC Writer. Each opens as a new project of your own to try things in; the project open now is saved and stays as it is.')}
      </p>
      <ul className="sample-list">
        {ordered.map((sample) => (
          <li key={sample.format}>
            <button type="button" className="welcome-sample" onClick={() => onPick(sample)}>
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
    </dialog>
  );
}
