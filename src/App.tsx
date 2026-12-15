import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import AppShell from "@/components/AppShell";
import { WeaveTransitionProvider } from "@/components/threadworks/WeaveTransition";

// Auth + entry
import NotYet from "./pages/NotYet";
import Admin from "./pages/Admin";

// New (Phase 1+) pages — kept reachable under /new/* in the background
import Journey from "./pages/Journey";
import ResourcesHub from "./pages/ResourcesHub";
import Module from "./pages/Module";
import Leader from "./pages/Leader";
import BestPractice from "./pages/BestPractice";

// Legacy pages — now the primary experience
import Landing from "./pages/Landing";
import SelfAssessment from "./pages/SelfAssessment";
import Training from "./pages/Training";
import Resources from "./pages/Resources";
import Inclusion from "./pages/Inclusion";
import Bookings from "./pages/Bookings";
import Profile from "./pages/Profile";
import LeaderCardBuilder from "./pages/LeaderCardBuilder";
import Tags from "./pages/Tags";

import NotFound from "./pages/NotFound";
import Privacy from "./pages/Privacy";
import RequireAuth from "./components/RequireAuth";
import RequireAdmin from "./components/RequireAdmin";
import StrikerDisplay from "./pages/StrikerDisplay";
import StrikerControl from "./pages/StrikerControl";
import CookieBanner from "./components/CookieBanner";
import DemoModeBar from "./components/DemoModeBar";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <WeaveTransitionProvider>
        <DemoModeBar />
        <CookieBanner />
        <Routes>
          {/* Entry — public landing with sign-in */}
          <Route path="/" element={<Landing />} />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/post-login" element={<Navigate to="/" replace />} />
          <Route path="/not-yet" element={<RequireAuth><NotYet /></RequireAuth>} />
          <Route path="/admin" element={<RequireAdmin><Admin /></RequireAdmin>} />
          <Route path="/admin/striker" element={<RequireAdmin><StrikerDisplay /></RequireAdmin>} />
          <Route path="/admin/striker/control" element={<RequireAdmin><StrikerControl /></RequireAdmin>} />

          {/* Legacy — primary experience */}
          <Route path="/self-assessment" element={<RequireAuth><AppShell><SelfAssessment /></AppShell></RequireAuth>} />
          <Route path="/training" element={<RequireAuth><AppShell><Training /></AppShell></RequireAuth>} />
          <Route path="/resources" element={<RequireAuth><Resources /></RequireAuth>} />
          <Route path="/planner" element={<Navigate to="/new/journey" replace />} />
          <Route path="/inclusion" element={<RequireAuth><AppShell><Inclusion /></AppShell></RequireAuth>} />
          <Route path="/bookings" element={<RequireAuth><AppShell><Bookings /></AppShell></RequireAuth>} />
          <Route path="/leaders" element={<Navigate to="/" replace />} />
          <Route path="/leaders/card" element={<RequireAuth><LeaderCardBuilder /></RequireAuth>} />
          <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
          <Route path="/tags" element={<RequireAuth><AppShell><Tags /></AppShell></RequireAuth>} />

          {/* New pages — kept in background under /new/* */}
          <Route path="/new/journey" element={<RequireAuth><Journey /></RequireAuth>} />
          <Route path="/new/module/:moduleId" element={<RequireAuth><Module /></RequireAuth>} />
          <Route path="/new/resources" element={<RequireAuth><ResourcesHub /></RequireAuth>} />
          <Route path="/new/leader" element={<RequireAuth><Leader /></RequireAuth>} />
          <Route path="/best-practice" element={<RequireAuth><BestPractice /></RequireAuth>} />
          <Route path="/connect" element={<Navigate to="/best-practice" replace />} />

          {/* Back-compat redirects from old new-paths */}
          <Route path="/journey" element={<Navigate to="/new/journey" replace />} />
          <Route path="/module/:moduleId" element={<Navigate to="/new/journey" replace />} />
          <Route path="/leader" element={<Navigate to="/new/leader" replace />} />

          {/* Legacy back-compat: old /legacy/* deep links */}
          <Route path="/legacy/home" element={<Navigate to="/home" replace />} />
          <Route path="/legacy/self-assessment" element={<Navigate to="/self-assessment" replace />} />
          <Route path="/legacy/training" element={<Navigate to="/training" replace />} />
          <Route path="/legacy/resources" element={<Navigate to="/resources" replace />} />
          <Route path="/legacy/inclusion" element={<Navigate to="/inclusion" replace />} />
          <Route path="/legacy/bookings" element={<Navigate to="/bookings" replace />} />

          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        </WeaveTransitionProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
