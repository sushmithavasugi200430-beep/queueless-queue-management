import { Link, useLocation } from "react-router";

export function Navbar() {
  const location = useLocation();

  const linkClass = (path: string) =>
    `nav-link${location.pathname === path ? " active" : ""}`;

  return (
    <header className="navbar">
      <Link to="/" className="brand" aria-label="Queueless home">
        <span className="brand-mark">Q</span>
        <span>Queueless</span>
      </Link>
      <nav className="nav-links" aria-label="Primary navigation">
        <Link to="/" className={linkClass("/")}>
          Visitor Registration
        </Link>
        <Link to="/token-confirmation" className={linkClass("/token-confirmation")}>
          Token Confirmation
        </Link>
        <Link to="/display" className={linkClass("/display")}>
          Public Queue Display
        </Link>
        <Link to="/admin/dashboard" className={linkClass("/admin/dashboard")}>
          Admin Panel
        </Link>
      </nav>
    </header>
  );
}

export default Navbar;
