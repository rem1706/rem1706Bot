import { Select } from '@base-ui/react/select';
import type { Guild } from '../lib/useBotStatus';

const ALL = '__all__';

interface Props {
  guilds: Guild[];
  selectedGuildId: string | null;
  onChange: (guildId: string | null) => void;
}

export default function ServerSelector({ guilds, selectedGuildId, onChange }: Props) {
  return (
    <Select.Root
      value={selectedGuildId ?? ALL}
      onValueChange={(value) => onChange(value === ALL ? null : String(value))}
      items={[{ label: 'All servers', value: ALL }, ...guilds.map((g) => ({ label: g.name, value: g.id }))]}
    >
      <Select.Trigger className="flex items-center gap-2 border border-border bg-panel px-3 py-1.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-border">
        <Select.Value />
        <Select.Icon className="text-ink-faint">▾</Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="z-50" sideOffset={4}>
          <Select.Popup className="max-h-64 overflow-y-auto border border-border bg-panel py-1 text-sm shadow-none">
            <Select.List>
              <Select.Item
                value={ALL}
                className="cursor-default px-3 py-1.5 text-ink outline-none data-[highlighted]:bg-border data-[highlighted]:text-paper"
              >
                <Select.ItemText>All servers</Select.ItemText>
              </Select.Item>
              {guilds.map((g) => (
                <Select.Item
                  key={g.id}
                  value={g.id}
                  className="cursor-default px-3 py-1.5 text-ink outline-none data-[highlighted]:bg-border data-[highlighted]:text-paper"
                >
                  <Select.ItemText>{g.name}</Select.ItemText>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
