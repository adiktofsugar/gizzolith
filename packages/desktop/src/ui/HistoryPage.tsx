import { Stack, Title } from "@mantine/core";
import { PostTable } from "./PostTable.tsx";

export function HistoryPage() {
  return (
    <Stack>
      <Title order={2}>History</Title>
      <PostTable filter={{ opened: true }} emptyMessage="Posts you open are listed here." />
    </Stack>
  );
}
