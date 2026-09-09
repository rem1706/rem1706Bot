import { ScrollArea } from '@base-ui/react/scroll-area';
import type { Status } from '../../lib/useBotStatus';
import { formatRelativeTime } from '../../lib/format';
import { widgetClass, widgetTitleClass, listItemClass } from '../../lib/widgetStyles';

interface Props {
  status: Status;
  selectedGuildId: string | null;
}

export default function ActivityWidget({ status, selectedGuildId }: Props) {
  const entries = selectedGuildId
    ? status.commandHistory.filter((entry) => entry.guildId === selectedGuildId)
    : status.commandHistory;
  const selectedGuildName = selectedGuildId
    ? status.guilds.find((g) => g.id === selectedGuildId)?.name
    : null;

  return (
    <div className={widgetClass}>
      <h2 className={widgetTitleClass}>
        Recent activity{selectedGuildName ? ` — ${selectedGuildName}` : ''}
      </h2>
      {entries.length === 0 ? (
        <p className="text-sm text-ink-muted">No commands run yet.</p>
      ) : (
        <ScrollArea.Root className="relative min-h-0 flex-1 overflow-hidden">
          <ScrollArea.Viewport className="h-full">
            <ScrollArea.Content>
              <ul className="flex flex-col gap-3">
                {entries.map((entry, i) => (
                  <li key={`${entry.at}-${i}`} className={listItemClass}>
                    <span className="font-semibold text-highlight">/{entry.name}</span>
                    <span className="text-ink-muted"> by {entry.user}</span>
                    {!selectedGuildId && (
                      <span className="text-xs text-ink-faint">{entry.guildName ?? 'DM'}</span>
                    )}
                    <span className="ml-auto whitespace-nowrap text-xs text-ink-faint">
                      {formatRelativeTime(entry.at)}
                    </span>
                  </li>
                ))}
              </ul>
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar className="flex w-1.5 justify-center opacity-0 transition-opacity data-[hovering]:opacity-100 data-[scrolling]:opacity-100">
            <ScrollArea.Thumb className="w-full bg-border" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      )}
    </div>
  );
}
