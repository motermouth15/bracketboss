import React from 'react';
import { FaCrown } from 'react-icons/fa';
import { Link, NavLink } from 'react-router-dom';

const Header = ({ user, onLoginClick, handleLogout }) => {
  return (
    <header className="app-header">
      <div className="app-title">
        <FaCrown className="title-icon" />
        <Link to="/" className="app-logo-link">
          <h1>BracketBoss</h1>
        </Link>
      </div>
      <div className="auth-section">
        {!user ? (
          <button onClick={onLoginClick}>Login</button>
        ) : (
          <div className="user-info">
            {/* Use user.name for a more personal greeting, falling back to username if needed */}
            <span>Welcome, {user.name || user.username}!</span>
            {user.is_admin ? (
              <NavLink to="/admin/users" className="nav-link">
                User Management
              </NavLink>
            ) : null}
            <button onClick={handleLogout}>Logout</button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
