import * as React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemeProvider } from "@/components/ThemeProvider";

const LandingPage = React.lazy(() =>
  import("@/pages/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const ResearchPage = React.lazy(() =>
  import("@/pages/ResearchPage").then((m) => ({ default: m.ResearchPage }))
);
const NotFoundPage = React.lazy(() =>
  import("@/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

export function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <BrowserRouter>
          <React.Suspense fallback={<div className="min-h-screen bg-[var(--canvas)]" />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/research" element={<ResearchPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </React.Suspense>
        </BrowserRouter>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
