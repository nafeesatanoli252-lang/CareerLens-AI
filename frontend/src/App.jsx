import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  FileUser,
  BriefcaseBusiness,
  GraduationCap,
  UserRound,
  Bell,
  ArrowUpRight,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  Circle
} from "lucide-react";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Outlet,
  Navigate,
  useLocation,
  useOutletContext
} from "react-router-dom";
import CVPage from "./pages/CVPage";
import SkillGapPage from "./pages/SkillGapPage";
import ProfilesPage from "./pages/ProfilesPage";
import OpportunitiesPage from "./pages/OpportunitiesPage";
import ProfilePage from "./pages/ProfilePage";
import {
  getCurrentCVAnalysis,
  getCurrentRecommendations,
  getCurrentCVText,
  getProfileCompletion
} from "./utils/cvSession";
import "./App.css";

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

function AppLayout() {
  const [profile, setProfile] = useState(emptyProfile);
  const [profileError, setProfileError] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    let active = true;
    fetch(`${API}/profile`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || "Unable to load profile.");
        }
        return data;
      })
      .then((data) => {
        if (active) {
          setProfile({ ...emptyProfile, ...data });
          setProfileError("");
        }
      })
      .catch((requestError) => {
        if (active) {
          setProfileError(requestError.message || "Unable to load profile.");
        }
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const pageTitles = {
    "/": "Dashboard",
    "/cv": "My CV",
    "/opportunities": "Opportunities",
    "/skills": "Skill Gap Analysis",
    "/profiles": "Professional Profiles",
    "/profile": "My Profile"
  };
  const pageTitle = pageTitles[location.pathname] || "CareerLens AI";
  const initials = profile.full_name?.trim()?.[0]?.toUpperCase();

  const navLink = (to, label, Icon, end = false) => (
    <NavLink
      to={to}
      end={end}
      title={label}
      aria-label={label}
      className={({ isActive }) =>
        `nav-item ${isActive ? "active" : ""}`
      }
    >
      <Icon aria-hidden="true" />
      <span className="nav-label">{label}</span>
    </NavLink>
  );

  return (
    <div className="app">
      <aside className="sidebar">
        <NavLink to="/" className="brand" aria-label="CareerLens AI Dashboard">
          <div className="brand-icon">C</div>
          <span>CareerLens <b>AI</b></span>
        </NavLink>

        <p className="menu-label">MAIN MENU</p>
        <nav aria-label="Main navigation">
          {navLink("/", "Dashboard", LayoutDashboard, true)}
          {navLink("/cv", "My CV", FileUser)}
          {navLink("/opportunities", "Opportunities", BriefcaseBusiness)}
          {navLink("/skills", "Skill Gap Analysis", GraduationCap)}
          {navLink("/profiles", "Professional Profiles", UserRound)}
          {navLink("/profile", "My Profile", UserRound)}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <Sparkles />
            <b>AI Career Assistant</b>
            <p>Get guidance based on your uploaded CV.</p>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h2>{pageTitle}</h2>
            <p>Welcome back{profile.full_name ? `, ${profile.full_name}` : ""}! Let's build your future.</p>
          </div>

          <div className="top-actions">
            <div className="notification-wrapper">
              <button
                className="icon-btn"
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((current) => !current)}
              >
                <Bell />
              </button>
              {notificationsOpen && (
                <div className="notification-popover" role="status">
                  <b>Notifications</b>
                  <p>The backend does not currently provide a notification feed.</p>
                </div>
              )}
            </div>

            <NavLink
              to="/profile"
              className="avatar-link"
              aria-label="Open My Profile"
              title="My Profile"
            >
              {initials
                ? <span className="avatar">{initials}</span>
                : <span className="avatar"><UserRound size={20} /></span>}
            </NavLink>
          </div>
        </header>

        {profileError && (
          <p className="error-message" role="alert">
            {profileError}
          </p>
        )}

        <Outlet context={{ profile, setProfile, profileLoading }} />
      </main>
    </div>
  );
}

function Dashboard() {
  const { profile } = useOutletContext();
  const [analysis, setAnalysis] = useState(() => getCurrentCVAnalysis());
  const [recommendations, setRecommendations] = useState(
    () => getCurrentRecommendations()
  );
  const [recommendationError, setRecommendationError] = useState("");
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [guidance, setGuidance] = useState("");
  const [guidanceError, setGuidanceError] = useState("");
  const [guidanceLoading, setGuidanceLoading] = useState(false);
  const recommendationRequest = useRef(null);
  const [hasUploadedCV] = useState(() => Boolean(getCurrentCVText()));

  const skills = [
    ...(Array.isArray(analysis?.technical_skills)
      ? analysis.technical_skills
      : []),
    ...(Array.isArray(analysis?.soft_skills)
      ? analysis.soft_skills
      : [])
  ];
  const uniqueSkills = [...new Set(
    skills.filter((skill) => typeof skill === "string")
      .map((skill) => skill.trim())
      .filter(Boolean)
      .map((skill) => skill.toLowerCase())
  )];
  const jobs = Array.isArray(recommendations?.recommendations)
    ? recommendations.recommendations
    : [];
  const profileCompletion = getProfileCompletion(profile);

  useEffect(() => {
    const currentAnalysis = getCurrentCVAnalysis();
    setAnalysis(currentAnalysis);
    if (!currentAnalysis) {
      setRecommendations(null);
      setRecommendationError("");
      return;
    }

    const cached = getCurrentRecommendations();
    if (cached) {
      setRecommendations(cached);
      return;
    }

    const cvSkills = Array.isArray(currentAnalysis.technical_skills)
      ? currentAnalysis.technical_skills
      : [];
    if (!cvSkills.length) {
      setRecommendations(null);
      setRecommendationError("No technical CV skills are available for job matching.");
      return;
    }

    setRecommendationsLoading(true);
    setRecommendationError("");
    if (!recommendationRequest.current) {
      recommendationRequest.current = fetch(`${API}/recommend-jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skills: cvSkills })
      }).then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || "Unable to load recommendations.");
        }
        return data;
      });
    }

    recommendationRequest.current
      .then((data) => {
        if (!Array.isArray(data.recommendations)) {
          throw new Error("The recommendations response was incomplete.");
        }
        setRecommendations(data);
        localStorage.setItem("careerLensJobs", JSON.stringify(data));
      })
      .catch((requestError) => {
        setRecommendationError(
          requestError.message || "Unable to load recommendations."
        );
      })
      .finally(() => setRecommendationsLoading(false));
  }, []);

  const requestGuidance = async () => {
    if (guidanceLoading) return;
    const extractedText = getCurrentCVText();
    if (!extractedText) {
      setGuidanceError("Upload a CV before requesting career guidance.");
      return;
    }

    setGuidanceLoading(true);
    setGuidanceError("");
    setGuidance("");
    try {
      const response = await fetch(`${API}/career-guidance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ extracted_text: extractedText })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to get career guidance.");
      }
      if (!data.guidance) {
        throw new Error("The career guidance response was empty.");
      }
      setGuidance(data.guidance);
    } catch (requestError) {
      setGuidanceError(
        requestError.message || "Unable to get career guidance."
      );
    } finally {
      setGuidanceLoading(false);
    }
  };

  const onboarding = [
    {
      label: "Upload and analyze your CV",
      complete: Boolean(analysis),
      description: analysis
        ? "Your CV analysis is available."
        : "Submit your CV to extract skills and receive recommendations.",
      to: "/cv",
      action: "Open My CV"
    },
    {
      label: "Complete your profile",
      complete: profileCompletion === 100,
      description: `${profileCompletion}% of profile information is complete.`,
      to: "/profile",
      action: profileCompletion ? "Edit Profile" : "Complete Profile"
    },
    {
      label: "Explore opportunities",
      complete: jobs.length > 0,
      description: jobs.length
        ? `${jobs.length} CV skill-matched opportunities available.`
        : "Explore job matches based on your analyzed CV skills.",
      to: "/opportunities",
      action: "View Opportunities"
    }
  ];

  return (
    <div className="dashboard-content">
      <section className="welcome">
        <div>
          <span className="welcome-tag">
            <Sparkles size={15} /> AI POWERED CAREER PLATFORM
          </span>
          <h1>Discover your potential.<br />Build your future.</h1>
          <p>
            Your career journey starts here. Let AI help you find the right opportunities.
          </p>
          <NavLink to="/opportunities" className="primary-btn">
            Explore Career Opportunities <ArrowUpRight size={17} />
          </NavLink>
        </div>
        <div className="welcome-art">
          <TrendingUp size={90} />
        </div>
      </section>

      <section className="stats">
        <NavLink to="/cv" className="stat-card stat-card-link">
          <div className="stat-icon purple"><FileUser /></div>
          <p>CV Status</p>
          <h2>{hasUploadedCV || analysis ? "Uploaded" : "Not Uploaded"}</h2>
          <span>{analysis ? "CV analyzed this session" : "Upload a CV to get started"}</span>
        </NavLink>
        <NavLink to="/opportunities" className="stat-card stat-card-link">
          <div className="stat-icon blue"><BriefcaseBusiness /></div>
          <p>Recommended Jobs</p>
          <h2>{jobs.length}</h2>
          <span>{recommendationsLoading ? "Loading recommendations" : "Based on CV technical skills"}</span>
        </NavLink>
        <NavLink to="/skills" className="stat-card stat-card-link">
          <div className="stat-icon orange"><TrendingUp /></div>
          <p>Skills Identified</p>
          <h2>{analysis ? uniqueSkills.length : 0}</h2>
          <span>{analysis ? "Technical and soft skills in latest CV" : "Available after CV analysis"}</span>
        </NavLink>
        <NavLink to="/profile" className="stat-card stat-card-link">
          <div className="stat-icon green"><CheckCircle2 /></div>
          <p>Profile Completion</p>
          <h2>{profileCompletion}%</h2>
          <span>Calculated from saved profile fields</span>
        </NavLink>
      </section>

      <section className="content-grid">
        <div className="panel">
          <h3>Get Started with CareerLens</h3>
          <p>Progress is based on your saved profile and CV analysis.</p>
          {onboarding.map((item) => {
            const StatusIcon = item.complete ? CheckCircle2 : Circle;
            return (
              <div className="task" key={item.label}>
                <div className="task-icon">
                  <StatusIcon color={item.complete ? "#168044" : undefined} />
                </div>
                <div className="task-copy">
                  <b>{item.label}</b>
                  <p>{item.description}</p>
                </div>
                <NavLink to={item.to} className="small-btn">{item.action}</NavLink>
              </div>
            );
          })}
        </div>

        <div className="panel assistant">
          <div className="ai-circle"><Sparkles size={30} /></div>
          <h3>Your AI Career Assistant</h3>
          <p>Receive practical career guidance generated from the CV you uploaded.</p>
          <button
            className="primary-btn"
            onClick={requestGuidance}
            disabled={guidanceLoading || !hasUploadedCV}
          >
            {guidanceLoading ? "Getting Guidance..." : "Get Career Guidance"}
            <ArrowUpRight size={17} />
          </button>
          {!hasUploadedCV && <p>Upload a CV first to enable personalized guidance.</p>}
          {guidanceError && <p className="error-message" role="alert">{guidanceError}</p>}
          {guidance && <div className="guidance-result">{guidance}</div>}
        </div>
      </section>

      <section className="panel dashboard-recommendations">
        <div className="section-title-row">
          <div>
            <h3>Recommended Opportunities</h3>
            <p>Matches use CV technical skills, not skill test scores.</p>
          </div>
          <NavLink className="small-btn" to="/opportunities">See all</NavLink>
        </div>
        {recommendationsLoading && <p>Loading recommendations...</p>}
        {recommendationError && <p className="error-message" role="alert">{recommendationError}</p>}
        {!analysis && <p>Analyze a CV to see matching opportunities.</p>}
        {analysis && !recommendationsLoading && !recommendationError && jobs.length === 0 && (
          <p>No opportunities were returned for the available CV skills.</p>
        )}
        {jobs.slice(0, 3).map((job) => (
          <div className="dashboard-job-row" key={job.job_role}>
            <div>
              <b>{job.job_role}</b>
              <span>{job.match_category}</span>
            </div>
            <strong>{job.match_score}%</strong>
          </div>
        ))}
      </section>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/cv" element={<CVPage />} />
          <Route path="/opportunities" element={<OpportunitiesPage />} />
          <Route path="/skills" element={<SkillGapPage />} />
          <Route path="/profiles" element={<ProfilesPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
