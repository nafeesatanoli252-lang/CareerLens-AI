import { useState } from "react";
import { AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { api } from "../api";

function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "register" && fullName.trim().length < 2) {
      setError("Full name must be at least 2 characters.");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const data =
        mode === "register"
          ? await api.register({
              email: trimmedEmail,
              full_name: fullName.trim(),
              password,
            })
          : await api.login({ email: trimmedEmail, password });
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="brand" style={{ marginBottom: 10 }}>
          <div className="brand-icon">C</div>
          <span style={{ color: "#0f172a" }}>
            CareerLens <b style={{ color: "#2563eb" }}>AI</b>
          </span>
        </div>
        <p style={{ fontSize: 13.5, color: "#64748b", lineHeight: 1.55 }}>
          Sign in or create an account to upload your CV, manage your career profile, and run real profile checks.
        </p>

        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="alert alert-error">
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === "register" && (
            <div className="form-field">
              <label htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane Doe"
                required
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane@example.com"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 6 }}
            disabled={loading}
          >
            {loading && <Loader2 size={16} />}
            {loading
              ? mode === "register"
                ? "Creating Account..."
                : "Signing In..."
              : mode === "register"
                ? "Create Account"
                : "Sign In"}
          </button>
        </form>

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            gap: 8,
            alignItems: "center",
            fontSize: 12,
            color: "#64748b",
          }}
        >
          <ShieldCheck size={16} color="#2563eb" />
          <span>Your CV records and profile checks are isolated per account.</span>
        </div>
      </div>
    </div>
  );
}

export default AuthPage;
