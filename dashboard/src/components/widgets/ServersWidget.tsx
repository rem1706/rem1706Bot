import { ScrollArea } from '@base-ui/react/scroll-area';
import type { Guild, Status } from '../../lib/useBotStatus';
import { formatRelativeTime } from '../../lib/format';
import { widgetClass, widgetTitleClass, listItemClass } from '../../lib/widgetStyles';

interface Props {
  status: Status;
  selectedGuildId: string | null;
}

function GuildAvatar({ guild, size }: { guild: Guild; size: number }) {
  if (guild.iconUrl) {
    return (
      <img
        src={guild.iconUrl}
        alt=""
        width={size}
        height={size}
        className="border border-border-subtle object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center border border-border-subtle bg-border-subtle text-ink-muted"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {guild.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function GuildDetail({ guild }: { guild: Guild }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3">
        <GuildAvatar guild={guild} size={48} />
        <div>
          <strong className="block text-base text-ink">{guild.name}</strong>
          <span className="font-mono text-xs text-ink-faint">{guild.id}</span>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-ink-muted">Members</dt>
        <dd className="text-right text-ink">{guild.memberCount}</dd>
        <dt className="text-ink-muted">Owner ID</dt>
        <dd className="truncate text-right font-mono text-xs text-ink">{guild.ownerId}</dd>
        <dt className="text-ink-muted">Bot joined</dt>
        <dd className="text-right text-ink">{guild.joinedAt ? formatRelativeTime(guild.joinedAt) : '—'}</dd>
      </dl>
    </div>
  );
}

export default function ServersWidget({ status, selectedGuildId }: Props) {
  const selected = selectedGuildId ? status.guilds.find((g) => g.id === selectedGuildId) : null;

  if (selected) {
    return (
      <div className={widgetClass}>
        <h2 className={widgetTitleClass}>Server</h2>
        <GuildDetail guild={selected} />
      </div>
    );
  }

  return (
    <div className={widgetClass}>
      <h2 className={widgetTitleClass}>Servers ({status.guilds.length})</h2>
      {status.guilds.length === 0 ? (
        <p className="text-sm text-ink-muted">Not in any servers.</p>
      ) : (
        <ScrollArea.Root className="relative min-h-0 flex-1 overflow-hidden">
          <ScrollArea.Viewport className="h-full">
            <ScrollArea.Content>
              <ul className="flex flex-col gap-3">
                {status.guilds.map((guild) => (
                  <li key={guild.id} className={listItemClass}>
                    <GuildAvatar guild={guild} size={20} />
                    <span className="font-semibold text-highlight">{guild.name}</span>
                    <span className="ml-auto text-ink-muted">{guild.memberCount} members</span>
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
