import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";

const API = "http://127.0.0.1:8000";

const emptyProfile = {
  full_name: "",
  email: "",
  phone: "",
  location: "",
  linkedin_url: "",
  github_url: "",
  portfolio_url: "",
  education: [],
  experience: [],
  technical_skills: [],
  soft_skills: [],
  projects: [],
  manual_fields: [],
  field_sources: {}
};

const newEducation = () => ({
  degree: "",
  university: "",
  department: "",
  start_year: "",
  graduation_year: ""
});

const newExperience = () => ({
  job_title: "",
  company_name: "",
  employment_type: "",
  start_date: "",
  end_date: "",
  description: ""
});

const newProject = () => ({
  name: "",
  description: "",
  technologies: [],
  url: ""
});

function ProfilePage() {
  const { profile, setProfile, profileLoading } = useOutletContext();
  const [draft, setDraft] = useState(profile || emptyProfile);
  const [editing, setEditing] = useState(false);
  const [showComplete, setShowComplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [assessments, setAssessments] = useState([]);
  const [assessmentsError, setAssessmentsError] = useState("");

  useEffect(() => {
    setDraft(profile || emptyProfile);
  }, [profile]);

  useEffect(() => {
    let active = true;
    fetch(`${API}/skill-assessments`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || "Unable to load skill assessments.");
        }
        return data;
      })
      .then((data) => {
        if (active) setAssessments(Array.isArray(data) ? data : []);
      })
      .catch((requestError) => {
        if (active) {
          setAssessmentsError(
            requestError.message || "Unable to load skill assessments."
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const skills = useMemo(() => {
    const knownSkills = [
      ...(Array.isArray(draft.technical_skills) ? draft.technical_skills : []),
      ...(Array.isArray(draft.soft_skills) ? draft.soft_skills : []),
      ...assessments.map((assessment) => assessment.skill_name)
    ];
    return [...new Map(
      knownSkills
        .filter((skill) => typeof skill === "string" && skill.trim())
        .map((skill) => [skill.trim().toLowerCase(), skill.trim()])
    ).values()];
  }, [draft, assessments]);

  const assessmentBySkill = new Map(
    assessments.map((assessment) => [
      assessment.skill_name.trim().toLowerCase(),
      assessment
    ])
  );
  const completedAssessments = skills
    .map((skill) => ({
      skill,
      assessment: assessmentBySkill.get(skill.toLowerCase())
    }))
    .filter(({ assessment }) =>
      assessment?.self_rating != null
      || assessment?.ai_test_score != null
    );

  const changeField = (field, value) => {
    setDraft((current) => ({
      ...current,
      [field]: value,
      manual_fields: [...new Set([...(current.manual_fields || []), field])]
    }));
  };

  const changeListEntry = (listName, index, field, value) => {
    setDraft((current) => ({
      ...current,
      manual_fields: [...new Set([...(current.manual_fields || []), listName])],
      [listName]: current[listName].map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [field]: value } : entry
      )
    }));
  };

  const removeListEntry = (listName, index) => {
    setDraft((current) => ({
      ...current,
      manual_fields: [...new Set([...(current.manual_fields || []), listName])],
      [listName]: current[listName].filter(
        (_, entryIndex) => entryIndex !== index
      )
    }));
  };

  const entryLabel = (listName) => {
    if (listName === "education") return "Education";
    if (listName === "experience") return "Experience";
    return "Project";
  };

  const addListEntry = (listName, createEntry) => {
    setDraft((current) => ({
      ...current,
      manual_fields: [...new Set([...(current.manual_fields || []), listName])],
      [listName]: [...current[listName], createEntry()]
    }));
  };

  const sourceLabel = (field) => {
    const source = profile?.field_sources?.[field];
    if (source === "cv") return "From latest analyzed CV";
    if (source === "manual") return "Manually saved";
    return "Not provided";
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await fetch(`${API}/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft)
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to save profile.");
      }

      setProfile(data);
      setDraft(data);
      setEditing(false);
      setShowComplete(true);
      setNotice("Profile changes saved.");
    } catch (saveError) {
      setError(saveError.message || "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const cancelEditing = () => {
    setDraft(profile || emptyProfile);
    setEditing(false);
    setError("");
  };

  const hasSavedInformation = Boolean(
    profile?.full_name
    || profile?.email
    || profile?.phone
    || profile?.location
    || profile?.linkedin_url
    || profile?.github_url
    || profile?.portfolio_url
    || profile?.education?.length
    || profile?.experience?.length
    || profile?.technical_skills?.length
    || profile?.soft_skills?.length
    || profile?.projects?.length
  );

  const textInput = (label, field, type = "text") => (
    <label className="profile-field" key={field}>
      <span>{label}</span>
      <input
        type={type}
        value={draft[field] || ""}
        onChange={(event) => changeField(field, event.target.value)}
      />
    </label>
  );

  const listSection = (title, listName, fields, createEntry) => (
    <section className="profile-section" key={listName}>
      <div className="profile-section-heading">
        <h3>{title}</h3>
        <button
          type="button"
          className="small-btn"
          onClick={() => addListEntry(listName, createEntry)}
        >
          Add {entryLabel(listName)}
        </button>
      </div>
      {!draft[listName].length && (
        <p className="profile-muted">No {title.toLowerCase()} added yet.</p>
      )}
      {draft[listName].map((entry, index) => (
        <div className="profile-entry" key={`${listName}-${index}`}>
          <div className="profile-entry-heading">
            <b>{entryLabel(listName)} {index + 1}</b>
            <button
              type="button"
              className="profile-text-button"
              onClick={() => removeListEntry(listName, index)}
            >
              Remove
            </button>
          </div>
          <div className="profile-form-grid">
            {fields.map(([label, field, type]) => {
              const isArray = Array.isArray(entry[field]);
              return (
                <label className="profile-field" key={field}>
                  <span>{label}</span>
                  {field === "description" ? (
                    <textarea
                      rows="3"
                      value={entry[field] || ""}
                      onChange={(event) => changeListEntry(
                        listName, index, field, event.target.value
                      )}
                    />
                  ) : (
                    <input
                      type={type || "text"}
                      value={isArray ? entry[field].join(", ") : entry[field] || ""}
                      onChange={(event) => changeListEntry(
                        listName,
                        index,
                        field,
                        isArray
                          ? event.target.value.split(",").map((item) => item.trim()).filter(Boolean)
                          : event.target.value
                      )}
                    />
                  )}
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );

  return (
    <div className="page-content profile-page">
      <div className="page-heading-row">
        <div>
          <h1>My Profile</h1>
          <p>Manage your personal information, education, experience, skills, and projects.</p>
        </div>
        {!editing && !profileLoading ? (
          <button className="primary-btn profile-action" onClick={() => {
            setDraft(profile || emptyProfile);
            setEditing(true);
            setError("");
            setNotice("");
          }}>
            {hasSavedInformation ? "Edit Profile" : "Create Profile"}
          </button>
        ) : null}
      </div>

      <div className="profile-scope-note">
        Authentication is not configured. This app currently stores one shared profile and does not provide per-user data isolation.
      </div>

      {error && <p className="error-message" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}
      {profileLoading && <p>Loading saved profile...</p>}

      <section className="panel profile-summary">
        <div className="profile-avatar">
          <span>{profile?.full_name?.trim()?.[0]?.toUpperCase() || "?"}</span>
        </div>
        <div className="profile-summary-details">
          <h2>{profile?.full_name || "Your profile"}</h2>
          <p>{profile?.email || "Add your email address"}</p>
          <p>{profile?.location || "Add your location"}</p>
        </div>
      </section>

      {!editing && (
        <div className="profile-view-actions">
          <button
            className="small-btn"
            onClick={() => setShowComplete((current) => !current)}
          >
            {showComplete ? "Hide Complete Profile" : "View Complete Profile"}
          </button>
        </div>
      )}

      {editing ? (
        <form onSubmit={saveProfile}>
          <section className="panel profile-section">
            <h3>Personal Information</h3>
            <div className="profile-form-grid">
              {textInput("Full Name", "full_name")}
              {textInput("Email", "email", "email")}
              {textInput("Phone Number", "phone", "tel")}
              {textInput("Location / City", "location")}
              {textInput("LinkedIn URL", "linkedin_url", "url")}
              {textInput("GitHub URL", "github_url", "url")}
              {textInput("Portfolio Website", "portfolio_url", "url")}
            </div>
          </section>

          {listSection("Education", "education", [
            ["Degree", "degree"],
            ["University", "university"],
            ["Department", "department"],
            ["Start Year", "start_year"],
            ["Expected Graduation Year", "graduation_year"],
            ["Extracted CV Details", "details"]
          ], newEducation)}

          {listSection("Experiences", "experience", [
            ["Job Title", "job_title"],
            ["Company Name", "company_name"],
            ["Employment Type", "employment_type"],
            ["Start Date", "start_date"],
            ["End Date", "end_date"],
            ["Description", "description"]
          ], newExperience)}

          <section className="panel profile-section">
            <h3>Skills</h3>
            <p className="profile-muted">Enter skills you want associated with this profile, separated by commas.</p>
            <div className="profile-form-grid">
              {["technical_skills", "soft_skills"].map((field) => (
                <label className="profile-field" key={field}>
                  <span>{field === "technical_skills" ? "Technical Skills" : "Soft Skills"}</span>
                  <textarea
                    rows="3"
                    value={draft[field].join(", ")}
                    onChange={(event) => changeField(
                      field,
                      event.target.value.split(",").map((item) => item.trim()).filter(Boolean)
                    )}
                  />
                </label>
              ))}
            </div>
            <p className="profile-muted">Ratings and test scores below are fetched from the skill-assessment API, not entered here.</p>
          </section>

          {listSection("Projects", "projects", [
            ["Project Name", "name"],
            ["Description", "description"],
            ["Technologies Used (comma separated)", "technologies"],
            ["Project URL", "url", "url"]
          ], newProject)}

          <div className="profile-form-actions">
            <button className="primary-btn" type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </button>
            <button
              className="small-btn"
              type="button"
              onClick={cancelEditing}
              disabled={saving}
            >
              Cancel Editing
            </button>
          </div>
        </form>
      ) : showComplete ? (
        <>
          <section className="panel profile-section">
            <h3>Personal Information</h3>
            <div className="profile-data-grid">
              {[
                ["Candidate Name", profile?.full_name],
                ["Email", profile?.email],
                ["Phone Number", profile?.phone],
                ["Location / City", profile?.location],
                ["LinkedIn URL", profile?.linkedin_url],
                ["GitHub URL", profile?.github_url],
                ["Portfolio Website", profile?.portfolio_url]
              ].map(([label, value]) => (
                <p key={label}>
                  <b>{label}:</b> {value || "Not Provided"}
                  <span className="profile-source">
                    {sourceLabel({
                      "Candidate Name": "full_name",
                      "Email": "email",
                      "Phone Number": "phone",
                      "Location / City": "location",
                      "LinkedIn URL": "linkedin_url",
                      "GitHub URL": "github_url",
                      "Portfolio Website": "portfolio_url"
                    }[label])}
                  </span>
                </p>
              ))}
            </div>
          </section>

          <section className="panel profile-section">
            <h3>Education <span className="profile-source">{sourceLabel("education")}</span></h3>
            {profile?.education?.length ? (
              <ul className="profile-compact-list">
                {profile.education.map((item, index) => {
                  const details = [
                    item.degree,
                    item.university,
                    item.department
                  ].filter((value) => typeof value === "string" && value.trim());
                  const years = [
                    item.start_year,
                    item.graduation_year
                  ].filter((value) => typeof value === "string" && value.trim());
                  const summary = details.join(" · ");

                  return (
                    <li key={`education-${index}`}>
                      {summary && <strong>{summary}</strong>}
                      {years.length > 0 && (
                        <span className="profile-entry-meta">
                          {years.join(" – ")}
                        </span>
                      )}
                      {!summary && item.details && <span>{item.details}</span>}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="profile-muted">No education details saved.</p>}
          </section>

          <section className="panel profile-section">
            <h3>Professional Experience <span className="profile-source">{sourceLabel("experience")}</span></h3>
            {profile?.experience?.length ? (
              <ul className="profile-compact-list">
                {profile.experience.map((item, index) => {
                  const heading = [
                    item.job_title,
                    item.company_name,
                    item.employment_type
                  ].filter((value) => typeof value === "string" && value.trim());
                  const dates = [
                    item.start_date,
                    item.end_date
                  ].filter((value) => typeof value === "string" && value.trim());

                  return (
                    <li key={`experience-${index}`}>
                      {heading.length > 0 && <strong>{heading.join(" · ")}</strong>}
                      {dates.length > 0 && (
                        <span className="profile-entry-meta">
                          {dates.join(" – ")}
                        </span>
                      )}
                      {item.description && <span>{item.description}</span>}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="profile-muted">No professional experience saved.</p>}
          </section>

          <section className="panel profile-section">
            <h3>Skills & Assessments</h3>
            <p className="profile-source">
              Technical skills: {sourceLabel("technical_skills")} · Soft skills: {sourceLabel("soft_skills")}
            </p>
            {assessmentsError && <p className="error-message">{assessmentsError}</p>}
            {!completedAssessments.length ? (
              <p className="profile-muted">No completed skill assessments yet.</p>
            ) : completedAssessments.map(({ skill, assessment }) => {
              return (
                <article className="profile-entry skill-assessment-row" key={skill}>
                  <h4>{skill}</h4>
                  {assessment.self_rating != null && (
                    <span>Self-rating: {assessment.self_rating}/5</span>
                  )}
                  {assessment.ai_test_score != null && (
                    <span>AI test: {assessment.ai_test_score}%</span>
                  )}
                  {assessment.overall_skill_score != null && (
                    <span>Overall: {assessment.overall_skill_score}%</span>
                  )}
                </article>
              );
            })}
            <p className="profile-muted">
              Assessment records are returned by the existing unscoped skill APIs. Authentication and per-user assessment ownership are not implemented.
            </p>
          </section>

          <section className="panel profile-section">
            <h3>Projects <span className="profile-source">{sourceLabel("projects")}</span></h3>
            {profile?.projects?.length ? (
              <ul className="profile-compact-list project-compact-list">
                {profile.projects.map((item, index) => (
                  <li key={`project-${index}`}>
                    {item.name && <strong>{item.name}</strong>}
                    {item.description && <span>{item.description}</span>}
                    {Array.isArray(item.technologies) && item.technologies.length > 0 && (
                      <span className="profile-entry-meta">
                        Technologies: {item.technologies.join(", ")}
                      </span>
                    )}
                    {item.url && (
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        {item.url}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="profile-muted">No projects saved.</p>}
          </section>
        </>
      ) : (
        <section className="panel profile-section">
          {hasSavedInformation
            ? <p>Your profile is saved. Select “View Complete Profile” to see all sections.</p>
            : <p>No profile information is saved yet. Create your profile to get started.</p>}
        </section>
      )}
    </div>
  );
}

export default ProfilePage;
