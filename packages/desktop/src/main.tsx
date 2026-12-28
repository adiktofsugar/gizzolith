import { App } from "@feed-reader/core";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { Container } from "@needle-di/core";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import { browserProviders } from "./platform/browser-providers.ts";
import { AppLayout } from "./ui/AppLayout.tsx";
import { ServiceContext } from "./ui/service-context.ts";
import { StartupError } from "./ui/StartupError.tsx";

// MuPDF is a 10 MB download that the feed list doesn't need.
const ReaderTrialPage = lazy(async () => {
  const module = await import("./reader-trial/ReaderTrialPage.tsx");
  return { default: module.ReaderTrialPage };
});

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
        <Suspense>
          <Routes>
            <Route path="/reader-trial" element={<ReaderTrialPage />} />
            <Route path="*" element={<AppLayout />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ServiceContext>,
  );
} catch (error) {
  render(<StartupError error={error} />);
}
