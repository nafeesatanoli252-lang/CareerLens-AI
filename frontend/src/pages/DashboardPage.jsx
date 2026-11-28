import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileUser,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";

function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getDashboard()
      .then((res) => {
        if (active) {
          setData(res);
          setError("");
        }
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load dashboard data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="panel" style={{ textAlign: "center", padding: 48 }}>
        <p style={{ color: "#64748b", fontSize: 14 }}>Loading your career dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={loadDashboard}>
          <RefreshCw size={15} /> Retry
        </button>
      </div>
    );
  }

  const stats = data?.stats || {};
  const cv = data?.cv_summary;
  const profile = data?.career_profile || {};
  const verifications = data?.verifications || [];
  const activities = data?.recent_activity || [];

  return (
    <div>
      <header className="topbar">
        <div>
          <h1>Dashboard</h1>
          <p>
            Signed in as <strong>{data?.user?.full_name}</strong> &bull; Real-time profile &amp; verification overview
          </p>
        </div>

        <div className="top-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </header>

      <section className="welcome">
        <div>
          <span className="welcome-tag">
            <Sparkles size={13} /> CAREER INTELLIGENCE WORKSPACE
          </span>
          <h1>
            Build a verified, data-backed
            <br />
            career profile.
          </h1>
          <p>
            Upload your PDF or DOCX resume, review extracted credentials, and verify your public GitHub, LinkedIn, and portfolio links.
          </p>
          <div className="welcome-actions">
            <Link to="/cv" className="btn btn-white">
              {cv ? "Manage or Upload CV" : "Upload Your CV"} <ArrowUpRight size={15} />
            </Link>
            <Link to="/verifications" className="btn btn-outline-light">
              Verify Profiles <ShieldCheck size={15} />
            </Link>
          </div>
        </div>
        <div className="welcome-art">
          <TrendingUp size={52} color="#93c5fd" />
        </div>
      </section>

      <section className="stats">
        <div className="stat-card">
          <div className="stat-icon icon-blue">
            <FileUser size={19} />
          </div>
          <p>CV Upload Status</p>
          <h2>{cv ? "Processed" : "Not Uploaded"}</h2>
          <span>
            {cv
              ? `${cv.original_filename} (${cv.file_type.toUpperCase()}${cv.ocr_used ? " • OCR" : ""})`
              : "Upload a PDF or DOCX resume"}
          </span>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-navy">
            <TrendingUp size={19} />
          </div>
          <p>Extracted Skills</p>
          <h2>{stats.skills_identified ?? 0}</h2>
          <span>Stored in your career profile</span>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-amber">
            <ShieldCheck size={19} />
          </div>
          <p>Profile Checks</p>
          <h2>{stats.verifications_submitted ?? 0} / 3</h2>
          <span>GitHub, LinkedIn &amp; Portfolio</span>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-green">
            <CheckCircle2 size={19} />
          </div>
          <p>Profile Completion</p>
          <h2>{stats.profile_completion ?? 0}%</h2>
          <span>Based on saved DB fields</span>
        </div>
      </section>

      <section className="content-grid">
        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <h3>Career Profile Snapshot</h3>
              <p className="panel-sub">
                {profile.target_role || profile.headline || "Review or edit your extracted profile details."}
              </p>
            </div>
            <Link to="/profile" className="btn btn-secondary btn-sm">
              Edit Profile
            </Link>
          </div>

          {!cv && (profile.skills || []).length === 0 ? (
            <div className="alert alert-info" style={{ marginTop: 16, marginBottom: 0 }}>
              <span>
                No CV or career data saved yet. Go to <Link to="/cv"><b>CV Upload &amp; Review</b></Link> to upload your CV or add details manually in <Link to="/profile"><b>Career Profile</b></Link>.
              </span>
            </div>
          ) : (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 13, color: "#334155", marginBottom: 12, lineHeight: 1.6 }}>
                <strong>{profile.full_name || "Name not set"}</strong>
                {profile.email ? ` • ${profile.email}` : ""}
                {profile.phone ? ` • ${profile.phone}` : ""}
                {profile.location ? ` • ${profile.location}` : ""}
              </div>

              <p style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>
                Skills ({(profile.skills || []).length})
              </p>
              {(profile.skills || []).length > 0 ? (
                <div className="chip-list">
                  {profile.skills.slice(0, 14).map((skill) => (
                    <span key={skill} className="chip">
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="panel-sub">No skills recorded yet.</p>
              )}

              <div className="two-col" style={{ marginTop: 18 }}>
                <div>
                  <p style={{ fontSize: 12.5, fontWeight: 600, color: "#475569", marginBottom: 6 }}>
                    Education ({(profile.education || []).length})
                  </p>
                  {(profile.education || []).length > 0 ? (
                    <ul style={{ paddingLeft: 18, fontSize: 12.5, color: "#334155", lineHeight: 1.6 }}>
                      {profile.education.slice(0, 3).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="panel-sub">No education entries yet.</p>
                  )}
                </div>

                <div>
                  <p style={{ fontSize: 12.5, fontWeight: 600, color: "#475569", marginBottom: 6 }}>
                    Experience ({(profile.experience || []).length})
                  </p>
                  {(profile.experience || []).length > 0 ? (
                    <ul style={{ paddingLeft: 18, fontSize: 12.5, color: "#334155", lineHeight: 1.6 }}>
                      {profile.experience.slice(0, 3).map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="panel-sub">No experience entries yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <h3>Verification Status</h3>
              <p className="panel-sub">External link checks vs. your CV</p>
            </div>
            <Link to="/verifications" className="btn btn-secondary btn-sm">
              Check Profiles
            </Link>
          </div>

          <div style={{ marginTop: 14 }}>
            {verifications.length === 0 ? (
              <p className="panel-sub" style={{ paddingTop: 6 }}>
                No GitHub, LinkedIn, or portfolio URLs submitted yet.
              </p>
            ) : (
              verifications.map((ver) => (
                <div key={ver.id} className="list-row">
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: 13.5, textTransform: "capitalize" }}>
                      {ver.platform}
                    </strong>
                    <p
                      style={{
                        fontSize: 12,
                        color: "#64748b",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: 230,
                      }}
                    >
                      {ver.submitted_url}
                    </p>
                  </div>
                  <StatusBadge status={ver.verification_status} />
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <section className="panel">
        <h3>Recent Activity</h3>
        <p className="panel-sub">Recorded actions in your workspace</p>

        {activities.length === 0 ? (
          <p className="panel-sub" style={{ marginTop: 12 }}>
            No recorded activity yet.
          </p>
        ) : (
          <div style={{ marginTop: 12 }}>
            {activities.map((act) => (
              <div key={act.id} className="list-row">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Clock size={15} color="#2563eb" />
                  <div>
                    <strong style={{ fontSize: 13 }}>{act.action}</strong>
                    <p style={{ fontSize: 12, color: "#64748b" }}>{act.details}</p>
                  </div>
                </div>
                <span style={{ fontSize: 11.5, color: "#64748b" }}>
                  {act.created_at ? new Date(act.created_at).toLocaleString() : ""}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default DashboardPage;
