import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeSelector from './ThemeSelector';
import UserDropdown from './UserDropdown';
import ChangePasswordModal from './ChangePasswordModal';
import { FaCrown } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import './Header.css';

const Header = ({ onLoginClick }) => {
  const { user, logout } = useAuth();
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  return (
    <>
      <header className="app-header">
        <div className="app-title">
          <Link to="/" className="header-title-link">
            <FaCrown className="title-icon" />
            <h1>BracketBoss</h1>
          </Link>
        </div>
        <div className="header-controls">
          {/* Ensure the condition is a boolean to prevent rendering '0' */}
          {user && !!user.is_admin && <ThemeSelector />}
          {user ? (
            <div className="user-info">
              {!!user.is_admin && <Link to="/admin/users" className="button-secondary">Manage Users</Link>}
              <UserDropdown
                user={user}
                onLogout={logout}
                onChangePassword={() => setIsPasswordModalOpen(true)}
              />
            </div>
          ) : (
            <button onClick={onLoginClick} className="button">Login</button>
          )}
        </div>
      </header>
      {isPasswordModalOpen && (
        <ChangePasswordModal
          user={user}
          onClose={() => setIsPasswordModalOpen(false)}
        />
      )}
    </>
  );
};

export default Header;