import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { useService } from "../hooks.ts";
import { ProvideService } from "../ProvideService.tsx";

class Greeting {
  constructor(readonly text: string) {}
}

class Farewell {
  constructor(readonly text: string) {}
}

function Texts() {
  return `${useService(Greeting).text}, ${useService(Farewell).text}`;
}

it("provides a service below it, and leaves the others as they are", () => {
  const shared = new Map([
    [Greeting, new Greeting("shared hello")],
    [Farewell, new Farewell("shared bye")],
  ]);
  render(
    <MockServiceProvider services={shared}>
      <p>
        <Texts />
      </p>
      <p>
        <ProvideService token={Greeting} service={new Greeting("own hello")}>
          <Texts />
        </ProvideService>
      </p>
    </MockServiceProvider>,
  );
  expect(screen.getByText("shared hello, shared bye")).toBeDefined();
  expect(screen.getByText("own hello, shared bye")).toBeDefined();
});
