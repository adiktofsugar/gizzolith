import { App } from "@feed-reader/core";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { Container } from "@needle-di/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/notifications/styles.css";
import { DisplayPage } from "./display/DisplayPage.tsx";
import { PrioritizingPage } from "./prioritizing/PrioritizingPage.tsx";
import { browserProviders } from "./platform/browser-providers.ts";
import { AppLayout } from "./ui/AppLayout.tsx";
import { ServiceContext } from "./ui/hooks.ts";
import { StartupError } from "./ui/StartupError.tsx";

const container = new Container();
container.bindAll(...browserProviders);

const root = createRoot(document.getElementById("root")!);

function render(content: React.ReactNode): void {
  root.render(
    <StrictMode>
      <MantineProvider defaultColorScheme="auto">
        <Notifications />
        {content}
      </MantineProvider>
    </StrictMode>,
  );
}

try {
  await container.get(App).start();
  render(
    <ServiceContext value={container}>
      <BrowserRouter>
        <Routes>
          <Route path="/display/:feedId/:postId" element={<DisplayPage />} />
          <Route path="/prioritize" element={<PrioritizingPage />} />
          <Route path="*" element={<AppLayout />} />
        </Routes>
      </BrowserRouter>
    </ServiceContext>,
  );
} catch (error) {
  render(<StartupError error={error} />);
}
