import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Users } from "lucide-react";
import {
  getCurrentCVAnalysis,
  getCurrentProfileMatches
} from "../utils/cvSession";

const API = import.meta.env.VITE_API_URL
  || `${window.location.protocol}//${window.location.hostname}:8000`;

async function readApiResponse(response, fallbackMessage) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(fallbackMessage);
  }

  if (!response.ok) {
    throw new Error(
      typeof data.detail === "string" ? data.detail : fallbackMessage
    );
  }
  return data;
}

function getSkills(profile) {
  if (Array.isArray(profile.skills)) return profile.skills;
  if (typeof profile.skills === "string") {
    return profile.skills.split(",").map((skill) => skill.trim()).filter(Boolean);
  }
  return [];
}

function getDisplayName(name) {
  return String(name || "").replace(/^\s*Synthetic\s+Demo\b[\s:|,-]*/i, "").trim();
}

function ProfilesPage() {
  const [profiles, setProfiles] = useState([]);
  const [profilesLoading, setProfilesLoading] = useState(true);
  const [profilesError, setProfilesError] = useState("");
  const [search, setSearch] = useState("");
  const [jobTitleFilter, setJobTitleFilter] = useState("");
  const [skillFilter, setSkillFilter] = useState("");
  const [matches, setMatches] = useState(() => getCurrentProfileMatches());
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesError, setMatchesError] = useState("");
  const matchRequest = useRef(null);
  const analysis = useState(() => getCurrentCVAnalysis())[0];
  const cvSkills = Array.isArray(analysis?.technical_skills)
    ? analysis.technical_skills
    : [];

  useEffect(() => {
    let active = true;

    fetch(`${API}/profiles`)
      .then((response) =>
        readApiResponse(response, "Failed to load professional profiles.")
      )
      .then((data) => {
        const records = Array.isArray(data)
          ? data
          : Array.isArray(data?.profiles)
            ? data.profiles
            : null;
        if (!records) {
          throw new Error("The professional profiles response was invalid.");
        }
        if (active) setProfiles(records);
      })
      .catch((error) => {
        if (active) {
          setProfilesError(error.message || "Failed to load professional profiles.");
        }
      })
      .finally(() => {
        if (active) setProfilesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!analysis || !cvSkills.length) {
      setMatches(null);
      return;
    }

    const cached = getCurrentProfileMatches();
    if (cached) {
      setMatches(cached);
      return;
    }

    let active = true;
    setMatchesLoading(true);
    setMatchesError("");
    if (!matchRequest.current) {
      matchRequest.current = fetch(`${API}/match-profiles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skills: cvSkills })
      }).then((response) =>
        readApiResponse(response, "Profile matching failed.")
      );
    }

    matchRequest.current
      .then((data) => {
        if (!Array.isArray(data.matches)) {
          throw new Error("The profile matching response was incomplete.");
        }
        if (!active) return;
        setMatches(data);
        localStorage.setItem("careerLensMatches", JSON.stringify(data));
      })
      .catch((error) => {
        if (active) {
          setMatchesError(error.message || "Profile matching failed.");
        }
      })
      .finally(() => {
        matchRequest.current = null;
        if (active) setMatchesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [analysis]);

  const jobTitles = useMemo(
    () => [...new Set(profiles.map((profile) => profile.job_title).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right)),
    [profiles]
  );
  const skills = useMemo(
    () => [...new Set(profiles.flatMap(getSkills))]
      .sort((left, right) => left.localeCompare(right)),
    [profiles]
  );
  const filteredProfiles = useMemo(() => {
    const query = search.trim().toLowerCase();
    return profiles
      .map((profile, index) => ({ profile, number: index + 1 }))
      .filter(({ profile }) => {
        const profileSkills = getSkills(profile);
        const matchesSearch = !query || [
          getDisplayName(profile.name),
          profile.job_title,
          profile.experience,
          profile.education,
          ...profileSkills
        ].some((value) => String(value || "").toLowerCase().includes(query));
        const matchesTitle = !jobTitleFilter || profile.job_title === jobTitleFilter;
        const matchesSkill = !skillFilter || profileSkills.some(
          (skill) => skill.toLowerCase() === skillFilter.toLowerCase()
        );
        return matchesSearch && matchesTitle && matchesSkill;
      });
  }, [profiles, search, jobTitleFilter, skillFilter]);

  return (
    <div className="page-content profiles-page">
      <div className="page-heading-row">
        <div>
          <h1>Professional Profiles</h1>
          <p>Explore professional backgrounds and compare skills with your analyzed CV.</p>
        </div>
      </div>

      <section className="panel profiles-section">
        <div className="profiles-section-heading">
          <h2><Users size={20} /> All Profiles <span className="profile-count">{profiles.length}</span></h2>
        </div>

        <div className="profile-filters">
          <label className="profile-search">
            <Search size={17} aria-hidden="true" />
            <span className="visually-hidden">Search profiles</span>
            <input
              type="search"
              placeholder="Search name, title, skills, experience..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label>
            <span className="visually-hidden">Filter by job title</span>
            <select value={jobTitleFilter} onChange={(event) => setJobTitleFilter(event.target.value)}>
              <option value="">All job titles</option>
              {jobTitles.map((title) => <option key={title} value={title}>{title}</option>)}
            </select>
          </label>
          <label>
            <span className="visually-hidden">Filter by skill</span>
            <select value={skillFilter} onChange={(event) => setSkillFilter(event.target.value)}>
              <option value="">All skills</option>
              {skills.map((skill) => <option key={skill} value={skill}>{skill}</option>)}
            </select>
          </label>
        </div>

        {profilesLoading && <p>Loading professional profiles...</p>}
        {profilesError && <p className="error-message" role="alert">{profilesError}</p>}
        {!profilesLoading && !profilesError && profiles.length === 0 && (
          <p>No professional profiles are available.</p>
        )}
        {!profilesLoading && !profilesError && profiles.length > 0 && filteredProfiles.length === 0 && (
          <p>No profiles match these search criteria.</p>
        )}

        <div className="profile-record-grid">
          {filteredProfiles.map(({ profile, number }) => (
            <article className="panel profile-record" key={profile.id}>
              <div className="profile-card-heading">
                <span className="profile-number">Profile {number}</span>
                <h3>{getDisplayName(profile.name) || "Name not available"}</h3>
              </div>
              <p className="profile-job-title">{profile.job_title || "Job title not available"}</p>
              <p><b>Skills:</b> {getSkills(profile).join(", ") || "Not available"}</p>
              <p><b>Experience:</b> {profile.experience || "Not available"}</p>
              <p><b>Education:</b> {profile.education || "Not available"}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel profiles-section">
        <h2><Users size={20} /> Matches for Your Analyzed CV</h2>
        {!analysis && (
          <p>Please upload and analyze a CV before viewing profile matches.</p>
        )}
        {analysis && (
          <p className="profile-muted">
            CV skills used: {cvSkills.join(", ") || "No technical skills available"}.
          </p>
        )}
        {matchesLoading && <p>Matching CV skills with professional profiles...</p>}
        {matchesError && <p className="error-message" role="alert">{matchesError}</p>}
        {matches && !matchesLoading && (
          matches.matches.length ? (
            <div className="profile-record-grid">
              {matches.matches.map((match, index) => {
                const profileIndex = profiles.findIndex(
                  (profile) => String(profile.id) === String(match.profile_id)
                );
                const number = profileIndex >= 0 ? profileIndex + 1 : index + 1;
                return (
                  <article className="panel profile-record" key={match.profile_id}>
                    <div className="profile-card-heading">
                      <span className="profile-number">Profile {number}</span>
                      <h3>{getDisplayName(match.name) || "Name not available"}</h3>
                    </div>
                    <p className="profile-job-title">{match.job_title || "Job title not available"}</p>
                    <p><b>Matched skills:</b> {(match.matched_skills || []).join(", ") || "None"}</p>
                    <p><b>CV skill match:</b> {match.match_percentage}%</p>
                  </article>
                );
              })}
            </div>
          ) : (
            <p>No matching professional profiles were found for these CV skills.</p>
          )
        )}
      </section>
    </div>
  );
}

export default ProfilesPage;
