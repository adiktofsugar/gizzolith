import { App } from "@feed-reader/core";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { Container } from "@needle-di/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
// The layered versions lose to our own styles in any order, and the order changes when the build splits up the CSS.
import "@mantine/core/styles.layer.css";
import "@mantine/dates/styles.layer.css";
import "@mantine/notifications/styles.layer.css";
import "@mantine/spotlight/styles.layer.css";
import { DisplayPage } from "./display/DisplayPage.tsx";
import { PrioritizingPage } from "./prioritizing/PrioritizingPage.tsx";
import { tauriProviders } from "./platform/tauri-providers.ts";
import { SearchDialog } from "./search/SearchDialog.tsx";
import { AddFeedDialog } from "./ui/AddFeedDialog.tsx";
import { AppLayout } from "./ui/AppLayout.tsx";
import { ServiceContext } from "./ui/hooks.ts";
import { StartupError } from "./ui/StartupError.tsx";

const container = new Container();
container.bindAll(...tauriProviders);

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
        <AddFeedDialog />
        <SearchDialog />
      </BrowserRouter>
    </ServiceContext>,
  );
} catch (error) {
  render(<StartupError error={error} />);
}
