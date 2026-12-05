import { t } from '../i18n';
import { type BeatId, type ProjectFile, type StoryLayout, type StructuralUnitId } from '@vcwriter/domain';
import { StoryView, type ScriptDisplay, type ScriptLayout } from './StoryView';
import { AvSheet } from './AvSheet';
import type { PageStyle } from './ScriptOptions';
import { paneNamesFor } from '../panes';

interface MasterPanelProps {
  /** Bumped by Read back on a book: the page starts reading aloud. */
  readAloudAsk?: number;
  file: ProjectFile;
  layout?: StoryLayout;
  selectedBeatId: BeatId | null;
  onSelectBeat(beatId: BeatId): void;
  onUpdate(mutate: (current: ProjectFile) => ProjectFile): void;
  focusMode: boolean;
  focusTitleBeatId: BeatId | null;
  onTitleFocused(): void;
  dictationShortcut: string | null;
  onOpenUnit?(unitId: StructuralUnitId): void;
  onOpenBeat?(beatId: BeatId): void;
  /** What the Script shows besides the manuscript; held by the workspace. */
  display?: ScriptDisplay;
  onDisplay?(next: ScriptDisplay): void;
  /** One continuous page or a stack of sheets, and how big they are (§6.1). */
  scriptLayout?: ScriptLayout;
  onScriptLayout?(next: ScriptLayout): void;
  pageZoom?: number;
  onPageZoom?(next: number): void;
  pageStyle?: PageStyle;
  onPageStyle?(next: PageStyle): void;
  /** Short form only: where the board's playhead is while it plays (§5). */
  onPlayhead?(seconds: number | null): void;
}

/**
 * The Script, and nothing around it (addendum 02 §6).
 *
 * Research used to be a tab beside it, which meant that taking the Script
 * out to another monitor took research with it. It lives in the title bar
 * now (§3), where it does not depend on any section being here.
 */
export function MasterPanel(props: MasterPanelProps) {
  const { focusMode } = props;
  // "Script", "Manuscript" in a novel or a short story (§6.4), "Sheet" in
  // short form — where the document is an AV sheet (addendum 05 §1).
  const name = paneNamesFor(props.file.project.format).script;

  // Short form does not have a script to show: the sheet stands where the
  // Script stands, rather than beside it.
  const body =
    props.file.project.format === 'short_form' ? (
      <AvSheet
        file={props.file}
        onUpdate={props.onUpdate}
        selectedBeatId={props.selectedBeatId}
        onSelectRow={props.onSelectBeat}
        {...(props.onOpenBeat ? { onOpenRow: props.onOpenBeat } : {})}
        {...(props.onPlayhead ? { onPlayhead: props.onPlayhead } : {})}
      />
    ) : (
      <StoryView {...props} />
    );

  if (focusMode) {
    return (
      <section className="master focus" aria-label={name}>
        {body}
      </section>
    );
  }

  return (
    <section className="master" aria-label={t('Master panel')}>
      {body}
    </section>
  );
}
