import { useAuth } from "../context/AuthContext.jsx";

function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="navbar">
      <div className="navbar-brand">
        <span className="brand-title">AI-Powered PDF Assistant</span>
      </div>

      <div className="navbar-actions">
        {user && (
          <span className="user-badge" title={user.email}>
            {user.name || user.email}
          </span>
        )}
        <button type="button" className="btn btn-secondary" onClick={logout}>
          Logout
        </button>
      </div>
    </header>
  );
}

export default Navbar;
