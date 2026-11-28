import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save } from "lucide-react";
import { api } from "../api";

const toLines = (arr) => (Array.isArray(arr) ? arr.join("\n") : "");
const fromLines = (text) =>
  text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
const fromCommaList = (text) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    headline: "",
    location: "",
    target_role: "",
    summary: "",
    skillsText: "",
    educationText: "",
    experienceText: "",
    projectsText: "",
    certificationsText: "",
  });

  useEffect(() => {
    let active = true;
    api
      .getProfile()
      .then((res) => {
        if (!active) return;
        const p = res.profile || {};
        setForm({
          full_name: p.full_name || "",
          email: p.email || "",
          phone: p.phone || "",
          headline: p.headline || "",
          location: p.location || "",
          target_role: p.target_role || "",
          summary: p.summary || "",
          skillsText: Array.isArray(p.skills) ? p.skills.join(", ") : "",
          educationText: toLines(p.education),
          experienceText: toLines(p.experience),
          projectsText: toLines(p.projects),
          certificationsText: toLines(p.certifications),
        });
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load career profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!form.full_name.trim()) {
      setError("Full name is required.");
      return;
    }

    setSaving(true);
    try {
      await api.updateProfile({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        headline: form.headline.trim(),
        location: form.location.trim(),
        target_role: form.target_role.trim(),
        summary: form.summary.trim(),
        skills: fromCommaList(form.skillsText),
        education: fromLines(form.educationText),
        experience: fromLines(form.experienceText),
        projects: fromLines(form.projectsText),
        certifications: fromLines(form.certificationsText),
      });
      setMessage("Career profile saved persistently.");
    } catch (err) {
      setError(err.message || "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="panel" style={{ textAlign: "center", padding: 48 }}>
        <p className="panel-sub">Loading career profile...</p>
      </div>
    );
  }

  return (
    <div>
      <header className="topbar">
        <div>
          <h1>Career Profile</h1>
          <p>Manage your structured career record used for verification comparisons and skill gap analysis.</p>
        </div>
      </header>

      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}

      <form className="panel" onSubmit={handleSave}>
        <div className="form-grid">
          <div className="form-field">
            <label htmlFor="prof-name">Full Name *</label>
            <input
              id="prof-name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-email">Contact Email</label>
            <input
              id="prof-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-phone">Phone Number</label>
            <input
              id="prof-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-location">Location</label>
            <input
              id="prof-location"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="City, Country"
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-headline">Professional Headline</label>
            <input
              id="prof-headline"
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              placeholder="Full-Stack Software Engineer"
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-role">Target Role</label>
            <input
              id="prof-role"
              value={form.target_role}
              onChange={(e) => setForm({ ...form, target_role: e.target.value })}
              placeholder="Python Developer"
            />
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="prof-summary">Professional Summary</label>
          <textarea
            id="prof-summary"
            rows={3}
            value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })}
          />
        </div>

        <div className="form-field">
          <label htmlFor="prof-skills">Skills (comma-separated)</label>
          <textarea
            id="prof-skills"
            rows={2}
            value={form.skillsText}
            onChange={(e) => setForm({ ...form, skillsText: e.target.value })}
          />
        </div>

        <div className="two-col">
          <div className="form-field">
            <label htmlFor="prof-edu">Education (one per line)</label>
            <textarea
              id="prof-edu"
              rows={4}
              value={form.educationText}
              onChange={(e) => setForm({ ...form, educationText: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-exp">Work Experience (one per line)</label>
            <textarea
              id="prof-exp"
              rows={4}
              value={form.experienceText}
              onChange={(e) => setForm({ ...form, experienceText: e.target.value })}
            />
          </div>
        </div>

        <div className="two-col">
          <div className="form-field">
            <label htmlFor="prof-proj">Projects (one per line)</label>
            <textarea
              id="prof-proj"
              rows={3}
              value={form.projectsText}
              onChange={(e) => setForm({ ...form, projectsText: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label htmlFor="prof-cert">Certifications (one per line)</label>
            <textarea
              id="prof-cert"
              rows={3}
              value={form.certificationsText}
              onChange={(e) => setForm({ ...form, certificationsText: e.target.value })}
            />
          </div>
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? <Loader2 size={16} /> : <Save size={16} />}
          {saving ? "Saving..." : "Save Career Profile"}
        </button>
      </form>
    </div>
  );
}

export default ProfilePage;
