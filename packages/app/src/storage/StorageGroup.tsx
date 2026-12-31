import { Paper, Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

interface StorageGroupProps {
  name: string;
  description?: string;
  children: ReactNode;
}

export function StorageGroup({ name, description, children }: StorageGroupProps) {
  return (
    <Paper component="section" aria-label={name} withBorder p="md">
      <Stack gap="lg">
        <div>
          <Title order={3}>{name}</Title>
          {description && <Text c="dimmed">{description}</Text>}
        </div>
        {children}
      </Stack>
    </Paper>
  );
}
