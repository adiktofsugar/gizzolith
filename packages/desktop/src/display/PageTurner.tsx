import { Button, Group, Text } from "@mantine/core";
import { useHotkeys } from "@mantine/hooks";

interface PageTurnerProps {
  pageIndex: number;
  pageCount: number;
  onTurn: (pageIndex: number) => void;
}

export function PageTurner({ pageIndex, pageCount, onTurn }: PageTurnerProps) {
  const turn = (step: number) => {
    const next = pageIndex + step;
    if (next >= 0 && next < pageCount) onTurn(next);
  };
  useHotkeys([
    ["ArrowLeft", () => turn(-1)],
    ["ArrowRight", () => turn(1)],
  ]);

  return (
    <Group gap="xs">
      <Button variant="default" disabled={pageIndex === 0} onClick={() => turn(-1)}>
        Previous
      </Button>
      <Text>
        Page {pageIndex + 1} of {pageCount}
      </Text>
      <Button variant="default" disabled={pageIndex >= pageCount - 1} onClick={() => turn(1)}>
        Next
      </Button>
    </Group>
  );
}
