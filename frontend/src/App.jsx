import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { api, getStoredToken, setStoredToken } from "./api";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import CVPage from "./pages/CVPage";
import ProfilePage from "./pages/ProfilePage";
import VerificationPage from "./pages/VerificationPage";
import SkillGapPage from "./pages/SkillGapPage";
import "./App.css";

function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(() => Boolean(getStoredToken()));

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setStoredToken("");
    };
    window.addEventListener("careerlens:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("careerlens:unauthorized", handleUnauthorized);
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    let active = true;
    api
      .getMe()
      .then((userData) => {
        if (active) setUser(userData);
      })
      .catch(() => {
        if (active) {
          setStoredToken("");
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleAuthSuccess = (token, userData) => {
    setStoredToken(token);
    setUser(userData);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore logout network failures and clear local session
    }
    setStoredToken("");
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="auth-wrapper">
        <div className="auth-card" style={{ textAlign: "center" }}>
          <p style={{ color: "#475569", fontSize: 14 }}>Restoring your CareerLens AI session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <BrowserRouter>
      <Layout user={user} onLogout={handleLogout}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/cv" element={<CVPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/verifications" element={<VerificationPage />} />
          <Route path="/skills" element={<SkillGapPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
