import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Info,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";

function VerificationPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [githubInput, setGithubInput] = useState("");
  const [linkedinInput, setLinkedinInput] = useState("");
  const [linkedinNote, setLinkedinNote] = useState("");
  const [linkedinConfirmed, setLinkedinConfirmed] = useState(false);
  const [portfolioInput, setPortfolioInput] = useState("");

  const [busyPlatform, setBusyPlatform] = useState("");
  const [verifications, setVerifications] = useState({});

  useEffect(() => {
    let active = true;
    api
      .listVerifications()
      .then((res) => {
        if (!active) return;
        const map = {};
        for (const item of res.verifications || []) {
          map[item.platform] = item;
        }
        setVerifications(map);
        if (map.github?.submitted_url) setGithubInput(map.github.submitted_url);
        if (map.linkedin?.submitted_url) {
          setLinkedinInput(map.linkedin.submitted_url);
          setLinkedinConfirmed(Boolean(map.linkedin.user_confirmed));
          setLinkedinNote(map.linkedin.user_confirmation_note || "");
        }
        if (map.portfolio?.submitted_url) setPortfolioInput(map.portfolio.submitted_url);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load profile verifications.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGitHubVerify = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!githubInput.trim()) {
      setError("Enter a GitHub username or profile URL.");
      return;
    }
    setBusyPlatform("github");
    try {
      const res = await api.verifyGitHub(githubInput.trim());
      setVerifications((prev) => ({ ...prev, github: res.verification }));
      setMessage(`GitHub check completed: ${res.verification.verification_status}`);
    } catch (err) {
      setError(err.message || "GitHub verification failed.");
    } finally {
      setBusyPlatform("");
    }
  };

  const handleLinkedInVerify = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!linkedinInput.trim()) {
      setError("Enter a LinkedIn profile URL.");
      return;
    }
    setBusyPlatform("linkedin");
    try {
      const res = await api.verifyLinkedIn(linkedinInput.trim());
      setVerifications((prev) => ({ ...prev, linkedin: res.verification }));
      setLinkedinConfirmed(Boolean(res.verification.user_confirmed));
      setMessage(`LinkedIn check completed: ${res.verification.verification_status}`);
    } catch (err) {
      setError(err.message || "LinkedIn URL validation failed.");
    } finally {
      setBusyPlatform("");
    }
  };

  const handleLinkedInConfirm = async () => {
    setError("");
    setMessage("");
    if (!linkedinInput.trim()) {
      setError("Enter your LinkedIn URL before confirming.");
      return;
    }
    setBusyPlatform("linkedin-confirm");
    try {
      const res = await api.confirmLinkedIn(
        linkedinInput.trim(),
        linkedinConfirmed,
        linkedinNote
      );
      setVerifications((prev) => ({ ...prev, linkedin: res.verification }));
      setMessage("LinkedIn user-assisted confirmation saved.");
    } catch (err) {
      setError(err.message || "Unable to save LinkedIn confirmation.");
    } finally {
      setBusyPlatform("");
    }
  };

  const handlePortfolioVerify = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!portfolioInput.trim()) {
      setError("Enter a public portfolio URL (https://...).");
      return;
    }
    setBusyPlatform("portfolio");
    try {
      const res = await api.verifyPortfolio(portfolioInput.trim());
      setVerifications((prev) => ({ ...prev, portfolio: res.verification }));
      setMessage(`Portfolio check completed: ${res.verification.verification_status}`);
    } catch (err) {
      setError(err.message || "Portfolio verification failed.");
    } finally {
      setBusyPlatform("");
    }
  };

  const gh = verifications.github;
  const li = verifications.linkedin;
  const pf = verifications.portfolio;

  return (
    <div>
      <header className="topbar">
        <div>
          <h1>Professional Profile Verification</h1>
          <p>Validate your GitHub, LinkedIn, and personal portfolio links against your Career Profile.</p>
        </div>
      </header>

      <div className="alert alert-info">
        <Info size={18} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          <strong>Honest Verification Scope:</strong> A reachable URL or matching public text does{" "}
          <em>not</em> prove identity ownership, employment history, or academic credentials. Technical URL checks are strictly separated from identity verification.
        </span>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{message}</span>
        </div>
      )}

      {loading ? (
        <div className="panel" style={{ textAlign: "center", padding: 40 }}>
          <p className="panel-sub">Loading verification records...</p>
        </div>
      ) : (
        <div className="three-col">
          {/* GitHub */}
          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <h3>GitHub (REST API)</h3>
              <StatusBadge status={gh?.verification_status} />
            </div>
            <p className="panel-sub">Checks public profile &amp; repositories via official GitHub REST API.</p>

            <form onSubmit={handleGitHubVerify} style={{ marginTop: 14 }}>
              <div className="form-field">
                <label htmlFor="gh-input">GitHub Username or URL</label>
                <input
                  id="gh-input"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  placeholder="https://github.com/octocat"
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyPlatform === "github"}
              >
                {busyPlatform === "github" ? <Loader2 size={14} /> : <ShieldCheck size={14} />}
                {busyPlatform === "github" ? "Checking GitHub..." : "Verify GitHub"}
              </button>
            </form>

            {gh && (
              <div style={{ marginTop: 16, fontSize: 12.5, color: "#334155", lineHeight: 1.6 }}>
                <p>{gh.status_detail}</p>
                {gh.public_data?.login && (
                  <div style={{ marginTop: 10, padding: 10, background: "#f8fafc", borderRadius: 8 }}>
                    <div>
                      <strong>@{gh.public_data.login}</strong>
                      {gh.public_data.name ? ` (${gh.public_data.name})` : ""}
                    </div>
                    <div>Public Repos: {gh.public_data.public_repos ?? 0}</div>
                    {gh.public_data.languages?.length > 0 && (
                      <div>Languages: {gh.public_data.languages.join(", ")}</div>
                    )}
                    {gh.cv_comparison?.matched_skills?.length > 0 && (
                      <div style={{ color: "#047857", marginTop: 4 }}>
                        Matched CV Skills: {gh.cv_comparison.matched_skills.join(", ")}
                      </div>
                    )}
                    {gh.public_data.repositories?.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <strong>Recent Repos:</strong>
                        <ul style={{ paddingLeft: 16, marginTop: 4 }}>
                          {gh.public_data.repositories.slice(0, 4).map((repo) => (
                            <li key={repo.name}>
                              <a href={repo.url} target="_blank" rel="noreferrer">
                                {repo.name}
                              </a>
                              {repo.language ? ` (${repo.language})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* LinkedIn */}
          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <h3>LinkedIn</h3>
              <StatusBadge status={li?.verification_status} />
            </div>
            <p className="panel-sub">
              Validates URL format without scraping or bypassing LinkedIn restrictions.
            </p>

            <form onSubmit={handleLinkedInVerify} style={{ marginTop: 14 }}>
              <div className="form-field">
                <label htmlFor="li-input">LinkedIn Profile URL</label>
                <input
                  id="li-input"
                  value={linkedinInput}
                  onChange={(e) => setLinkedinInput(e.target.value)}
                  placeholder="https://www.linkedin.com/in/your-handle"
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyPlatform === "linkedin"}
              >
                {busyPlatform === "linkedin" ? <Loader2 size={14} /> : <ShieldCheck size={14} />}
                {busyPlatform === "linkedin" ? "Validating..." : "Validate LinkedIn URL"}
              </button>
            </form>

            {li && (
              <div style={{ marginTop: 16, fontSize: 12.5, color: "#334155", lineHeight: 1.6 }}>
                <p>{li.status_detail}</p>
                <div
                  style={{
                    marginTop: 12,
                    padding: 12,
                    background: "#fffbeb",
                    border: "1px solid #fde68a",
                    borderRadius: 8,
                  }}
                >
                  <strong style={{ display: "block", marginBottom: 6, color: "#92400e" }}>
                    User-Assisted Confirmation
                  </strong>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={linkedinConfirmed}
                      onChange={(e) => setLinkedinConfirmed(e.target.checked)}
                    />
                    <span>I confirm this LinkedIn profile URL belongs to me.</span>
                  </label>
                  <div className="form-field" style={{ marginTop: 8, marginBottom: 8 }}>
                    <input
                      value={linkedinNote}
                      onChange={(e) => setLinkedinNote(e.target.value)}
                      placeholder="Optional note (e.g., headline/role)"
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyPlatform === "linkedin-confirm"}
                    onClick={handleLinkedInConfirm}
                  >
                    {busyPlatform === "linkedin-confirm" ? "Saving..." : "Save Confirmation"}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Portfolio */}
          <section className="panel">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <h3>Portfolio Website</h3>
              <StatusBadge status={pf?.verification_status} />
            </div>
            <p className="panel-sub">Safely validates public reachability (SSRF-protected) &amp; compares metadata.</p>

            <form onSubmit={handlePortfolioVerify} style={{ marginTop: 14 }}>
              <div className="form-field">
                <label htmlFor="pf-input">Portfolio URL</label>
                <input
                  id="pf-input"
                  value={portfolioInput}
                  onChange={(e) => setPortfolioInput(e.target.value)}
                  placeholder="https://example.com"
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={busyPlatform === "portfolio"}
              >
                {busyPlatform === "portfolio" ? <Loader2 size={14} /> : <Globe size={14} />}
                {busyPlatform === "portfolio" ? "Checking URL..." : "Verify Portfolio"}
              </button>
            </form>

            {pf && (
              <div style={{ marginTop: 16, fontSize: 12.5, color: "#334155", lineHeight: 1.6 }}>
                <p>{pf.status_detail}</p>
                {pf.technical_check?.http_status && (
                  <div style={{ marginTop: 8 }}>
                    HTTP Status: <strong>{pf.technical_check.http_status}</strong>
                  </div>
                )}
                {pf.public_data?.title && (
                  <div style={{ marginTop: 8, padding: 10, background: "#f8fafc", borderRadius: 8 }}>
                    <div>
                      <strong>Title:</strong> {pf.public_data.title}
                    </div>
                    {pf.public_data.description && (
                      <div style={{ marginTop: 4 }}>
                        <strong>Description:</strong> {pf.public_data.description}
                      </div>
                    )}
                    {pf.cv_comparison?.matched_skills?.length > 0 && (
                      <div style={{ color: "#047857", marginTop: 4 }}>
                        Matched CV Skills: {pf.cv_comparison.matched_skills.join(", ")}
                      </div>
                    )}
                    <a
                      href={pf.submitted_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 6, color: "#2563eb" }}
                    >
                      Open URL <ExternalLink size={12} />
                    </a>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default VerificationPage;
