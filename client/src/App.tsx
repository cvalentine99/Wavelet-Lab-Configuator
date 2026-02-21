// ─── App — uSDR Web Control Panel ───────────────────────────────────────────
// Signal Lab Design System | IBM Plex Sans + JetBrains Mono
// Light blue-tinted background, deep slate sidebar, cyan accents

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "./contexts/ThemeContext";
import { ConnectionStatus } from "@/components/ConnectionStatus";
import { Sidebar } from "@/components/Sidebar";
import { RegisterEditor } from "@/pages/RegisterEditor";
import { GeneralProperties } from "@/pages/GeneralProperties";
import { SensorDashboard } from "@/pages/SensorDashboard";
import { ArchitectureOverview } from "@/pages/ArchitectureOverview";
import { BlueprintReference } from "@/pages/BlueprintReference";
import { useAppStore } from "@/store/useAppStore";
import { useWebSocket } from "@/hooks/useWebSocket";
import ErrorBoundary from "./components/ErrorBoundary";

// Initialize WebSocket connection at app root
function WebSocketInitializer() {
  useWebSocket(); // Sets up the WS connection
  return null;
}

function MainPanel() {
  const { selectedView } = useAppStore();

  return (
    <main className="flex-1 flex flex-col overflow-hidden">
      {selectedView === "device" && <RegisterEditor />}
      {selectedView === "general" && <GeneralProperties />}
      {selectedView === "sensors" && <SensorDashboard />}
      {(selectedView as string) === "architecture" && <ArchitectureOverview />}
      {(selectedView as string) === "blueprint" && <BlueprintReference />}
    </main>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster position="bottom-right" richColors />
          <WebSocketInitializer />
          <div className="h-screen flex flex-col overflow-hidden">
            {/* Top bar */}
            <ConnectionStatus />

            {/* Body: sidebar + main panel */}
            <div className="flex-1 flex overflow-hidden">
              <Sidebar />
              <div className="flex-1 flex flex-col overflow-hidden bg-sky-50/30">
                <MainPanel />
              </div>
            </div>
          </div>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
