import { describeError } from "@feed-reader/core";
import { Alert, Container } from "@mantine/core";

export function StartupError({ error }: { error: unknown }) {
  return (
    <Container size="sm" py="xl">
      <Alert color="red" title="The app couldn't start">
        {describeError(error)}
      </Alert>
    </Container>
  );
}
