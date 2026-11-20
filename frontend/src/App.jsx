
import {
  LayoutDashboard,
  FileUser,
  BriefcaseBusiness,
  GraduationCap,
  UserRound,
  Settings,
  Bell,
  ArrowUpRight,
  Upload,
  Sparkles,
  TrendingUp,
  CheckCircle2
} from "lucide-react";

import {
  BrowserRouter,
  Routes,
  Route,
  NavLink
} from "react-router-dom";

import CVPage from "./pages/CVPage";
import SkillGapPage from "./pages/SkillGapPage";
import "./App.css";

function Dashboard() {
  return (
    <div className="app">
      <aside className="sidebar">

        <div className="brand">
          <div className="brand-icon">C</div>
          <span>CareerLens <b>AI</b></span>
        </div>

        <p className="menu-label">MAIN MENU</p>

        <nav>
          <NavLink to="/" end className={({ isActive }) =>
            `nav-item ${isActive ? "active" : ""}`
          }>
            <LayoutDashboard /> Dashboard
          </NavLink>

          <NavLink to="/cv" className={({ isActive }) =>
            `nav-item ${isActive ? "active" : ""}`
          }>
            <FileUser /> My CV
          </NavLink>

          <a className="nav-item">
            <BriefcaseBusiness /> Opportunities
          </a>

          <NavLink to="/skills" className={({ isActive }) =>
            `nav-item ${isActive ? "active" : ""}`
          }>
            <GraduationCap /> Skill Gap Analysis
          </NavLink>

          <a className="nav-item">
            <UserRound /> My Profile
          </a>
        </nav>

        <div className="sidebar-bottom">
          <a className="nav-item">
            <Settings /> Settings
          </a>

          <div className="help-card">
            <Sparkles />
            <b>AI Career Assistant</b>
            <p>Discover your next career opportunity.</p>
          </div>
        </div>

      </aside>

      <main className="main">

        <header className="topbar">
          <div>
            <h2>Dashboard</h2>
            <p>Welcome back! Let's build your future.</p>
          </div>

          <div className="top-actions">
            <button className="icon-btn"><Bell /></button>
            <div className="avatar">U</div>
          </div>
        </header>

        <section className="welcome">
          <div>
            <span className="welcome-tag">
              <Sparkles size={15}/> AI POWERED CAREER PLATFORM
            </span>

            <h1>Discover your potential.<br/>Build your future.</h1>

            <p>
              Your career journey starts here.
              Let AI help you find the right opportunities.
            </p>

            <button className="primary-btn">
              Explore Career Opportunities <ArrowUpRight size={17}/>
            </button>
          </div>

          <div className="welcome-art">
            <TrendingUp size={90}/>
          </div>
        </section>

        <section className="stats">

          <div className="stat-card">
            <div className="stat-icon purple"><FileUser/></div>
            <p>CV Status</p>
            <h2>Not Uploaded</h2>
            <span>Upload your CV to get started</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon blue"><BriefcaseBusiness/></div>
            <p>Recommended Jobs</p>
            <h2>0</h2>
            <span>Personalized opportunities</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon orange"><TrendingUp/></div>
            <p>Skills Identified</p>
            <h2>0</h2>
            <span>AI skill analysis</span>
          </div>

          <div className="stat-card">
            <div className="stat-icon green"><CheckCircle2/></div>
            <p>Profile Completion</p>
            <h2>0%</h2>
            <span>Complete your profile</span>
          </div>

        </section>

        <section className="content-grid">

          <div className="panel">
            <h3>Get Started with CareerLens</h3>
            <p>Complete these steps to begin your career journey.</p>

            <div className="task">
              <div className="task-icon"><Upload/></div>
              <div>
                <b>Upload Your CV</b>
                <p>Submit your resume for AI analysis.</p>
              </div>
              <NavLink to="/cv" className="small-btn">
                Upload CV
              </NavLink>
            </div>

            <div className="task">
              <div className="task-icon"><UserRound/></div>
              <div>
                <b>Complete Your Profile</b>
                <p>Add your education and experience.</p>
              </div>
            </div>

            <div className="task">
              <div className="task-icon"><BriefcaseBusiness/></div>
              <div>
                <b>Explore Opportunities</b>
                <p>Find jobs and internships.</p>
              </div>
            </div>
          </div>

          <div className="panel assistant">
            <div className="ai-circle"><Sparkles size={30}/></div>
            <h3>Your AI Career Assistant</h3>
            <p>
              Get personalized career guidance,
              discover your strengths and identify skills you need to grow.
            </p>
            <button className="primary-btn">
              Get Career Guidance <ArrowUpRight size={17}/>
            </button>
          </div>

        </section>

        <footer>
          © 2026 CareerLens AI. Empowering your career journey.
        </footer>

      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/cv" element={<CVPage />} />
        <Route path="/skills" element={<SkillGapPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
