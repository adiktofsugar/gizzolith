import type { LimitedSpace, SpaceUsed } from "@feed-reader/core";
import { Group, Progress, Stack, Text, Title } from "@mantine/core";
import prettyBytes from "pretty-bytes";

interface SpaceUsageProps {
  name: string;
  description: string;
  space: SpaceUsed | LimitedSpace;
}

export function SpaceUsage({ name, description, space }: SpaceUsageProps) {
  const { fileCount, bytes } = space;
  const limitBytes = "limitBytes" in space ? space.limitBytes : null;
  const files = fileCount === 1 ? "1 file" : `${fileCount.toLocaleString()} files`;
  const used = prettyBytes(bytes);
  const amount = limitBytes === null ? used : `${used} of ${prettyBytes(limitBytes)}`;
  return (
    <Stack component="section" aria-label={name} gap="xs">
      <Group justify="space-between">
        <Title order={4}>{name}</Title>
        <Text>
          {amount} ({files})
        </Text>
      </Group>
      {limitBytes !== null && <Progress value={(bytes / limitBytes) * 100} aria-label={`${name}: space used`} />}
      <Text size="sm" c="dimmed">
        {description}
      </Text>
    </Stack>
  );
}
