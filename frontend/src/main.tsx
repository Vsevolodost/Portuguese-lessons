import { Brazil } from "./Brazil";
import React from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  useParams,
  useLocation,
  Navigate,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import "@fontsource-variable/manrope";
import "./styles.css";
import "./atlas.css";
import "./brazil.css";
import { Speaking } from "./Speaking";
import { LearnerProvider, useLearner } from "./store";
import { Conversation } from "./Conversation";
import { Classroom } from "./Classroom";
import { AuthScreen } from "./AuthScreen";
import { Onboarding } from "./Onboarding";
import { Account } from "./Account";
import { Exam } from "./Exam";
import { Dashboard, Program, Dictionary, Progress, About, Page } from "./pages";
import { Brand, PageHeading, Button } from "./components";
import { aiPracticeAvailable } from "./ai-practice.ts";
const client = new QueryClient();
function Lesson() {
  const { id } = useParams();
  return <Classroom key={id} />;
}
function MissingPage() {
  return (
    <Page>
      <PageHeading title="Страница не найдена" />
      <Button to="/">К занятиям</Button>
    </Page>
  );
}
function ScrollToTop() {
  const { pathname } = useLocation();
  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
function App() {
  const { user, loading, error } = useLearner();
  if (loading)
    return (
      <main className="loading-page">
        <Brand />
        <p role="status">Открываем твои занятия…</p>
      </main>
    );
  if (!user) return <AuthScreen error={error} />;
  if (!user.onboarded) return <Onboarding />;
  return (
    <Routes>
      <Route path="/account" element={<Page><Account /></Page>} />
      <Route
        path="/brazil"
        element={
          <Page>
            <Brazil />
          </Page>
        }
      />
      <Route path="/exam" element={<Page><Exam /></Page>} />
      <Route path="/start" element={<Navigate to="/account" replace />} />
      <Route
        path="/conversation/:id"
        element={
          !aiPracticeAvailable ? (
            <Navigate to="/program" replace />
          ) : (
            <Page>
              <Conversation />
            </Page>
          )
        }
      />
      <Route
        path="/speak/:id"
        element={
          <Page>
            <Speaking />
          </Page>
        }
      />
      <Route path="/lesson/:id" element={<Lesson />} />
      <Route
        path="/"
        element={
          <Page>
            <Dashboard />
          </Page>
        }
      />
      <Route
        path="/program"
        element={
          <Page>
            <Program />
          </Page>
        }
      />
      <Route
        path="/dictionary"
        element={
          <Page>
            <Dictionary />
          </Page>
        }
      />
      <Route
        path="/progress"
        element={
          <Page>
            <Progress />
          </Page>
        }
      />
      <Route
        path="/about"
        element={
          <Page>
            <About />
          </Page>
        }
      />
      <Route path="*" element={<MissingPage />} />
    </Routes>
  );
}
const Router =
  import.meta.env.VITE_GITHUB_PAGES === "true" ? HashRouter : BrowserRouter;
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={client}>
      <Router
        basename={import.meta.env.VITE_GITHUB_PAGES === "true" ? "/" : "/learn"}
      >
        <ScrollToTop />
        <LearnerProvider>
          <App />
        </LearnerProvider>
      </Router>
    </QueryClientProvider>
  </React.StrictMode>,
);
