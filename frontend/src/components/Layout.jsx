import {
  LayoutDashboard,
  FileUser,
  UserRound,
  ShieldCheck,
  GraduationCap,
  LogOut,
} from "lucide-react";
import { NavLink } from "react-router-dom";

function Layout({ user, onLogout, children }) {
  const initials = (user?.full_name || user?.email || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">C</div>
          <span>
            CareerLens <b>AI</b>
          </span>
        </div>

        <p className="menu-label">PLATFORM MODULES</p>

        <nav>
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
          >
            <LayoutDashboard /> Dashboard
          </NavLink>

          <NavLink
            to="/cv"
            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
          >
            <FileUser /> CV Upload & Review
          </NavLink>

          <NavLink
            to="/profile"
            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
          >
            <UserRound /> Career Profile
          </NavLink>

          <NavLink
            to="/verifications"
            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
          >
            <ShieldCheck /> Profile Verification
          </NavLink>

          <NavLink
            to="/skills"
            className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
          >
            <GraduationCap /> Skill Gap Analysis
          </NavLink>
        </nav>

        <div className="sidebar-bottom">
          <div className="user-pill">
            <div className="avatar">{initials || "U"}</div>
            <div className="user-pill-text">
              <strong>{user?.full_name || "User"}</strong>
              <span>{user?.email || ""}</span>
            </div>
          </div>

          <button type="button" className="nav-item" onClick={onLogout}>
            <LogOut /> Sign Out
          </button>
        </div>
      </aside>

      <main className="main">
        {children}
        <footer>
          CareerLens AI &copy; 2026 &mdash; Verified Career Intelligence Platform
        </footer>
      </main>
    </div>
  );
}

export default Layout;
