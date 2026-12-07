import { BrowserRouter, Route, Routes } from "react-router-dom";
import { DeskShell } from "@/components/DeskShell";
import { ThemeProvider } from "@/lib/theme";
import { OverviewPage } from "@/pages/OverviewPage";
import { RunPage } from "@/pages/RunPage";

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <DeskShell>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/run" element={<RunPage />} />
          </Routes>
        </DeskShell>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
