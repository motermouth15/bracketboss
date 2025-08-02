import React, { useState, useEffect } from 'react';
import axios from 'axios';
import DepartmentStep from './login/DepartmentStep';
import UserStep from './login/UserStep';
import PasswordStep from './login/PasswordStep';
import AdminLoginStep from './login/AdminLoginStep';


const API_URL = '/api';

const LoginModal = ({ onClose, onLoginSuccess }) => {
  const [step, setStep] = useState('departments'); // departments, users, password, admin
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Fetch departments on initial load
  useEffect(() => {
    const fetchDepartments = async () => {
      setIsLoading(true);
      try {
        const { data } = await axios.get(`${API_URL}/departments`);
        setDepartments(data);
      } catch (err) {
        setError('Could not load departments.');
      }
      setIsLoading(false);
    };
    fetchDepartments();
  }, []);

  const handleDepartmentSelect = async (department) => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await axios.get(`${API_URL}/users/by-department/${department}`);
      setUsers(data);
      setStep('users');
    } catch (err) {
      setError('Could not load users for this department.');
    }
    setIsLoading(false);
  };

  const handleUserSelect = async (user) => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await axios.post(`${API_URL}/login/user-select`, { userId: user.id });
      if (data.passwordRequired) {
        setSelectedUser(user);
        setStep('password');
      } else {
        onLoginSuccess(data.user);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'An error occurred.');
    }
    setIsLoading(false);
  };

  const handlePasswordSubmit = async (password) => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await axios.post(`${API_URL}/login`, { username: selectedUser.username, password });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Incorrect password or login failed.');
    }
    setIsLoading(false);
  };

  const handleAdminLoginSubmit = async ({ username, password }) => {
    setIsLoading(true);
    setError('');
    try {
      // This uses the original /api/login endpoint for a direct username/password check
      const { data } = await axios.post(`${API_URL}/login`, { username, password });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed.');
    }
    setIsLoading(false);
  };

  const renderCurrentStep = () => {
    if (isLoading) return <div className="login-loader">Loading...</div>;

    switch (step) {
      case 'admin':
        return <AdminLoginStep onSubmit={handleAdminLoginSubmit} onBack={() => { setError(''); setStep('departments'); }} />;
      case 'password':
        return <PasswordStep user={selectedUser} onSubmit={handlePasswordSubmit} onBack={() => { setError(''); setStep('users'); }} />;
      case 'users':
        return <UserStep users={users} onSelect={handleUserSelect} onBack={() => { setError(''); setStep('departments'); }} />;
      case 'departments':
      default:
        return (
          <>
            <DepartmentStep departments={departments} onSelect={handleDepartmentSelect} />
            <div className="admin-login-link-container">
              <button className="admin-login-link" onClick={() => { setError(''); setStep('admin'); }}>Admin Login</button>
            </div>
          </>
        );
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <button className="close-button" onClick={onClose}>&times;</button>
        {error && <p className="message">{error}</p>}
        {renderCurrentStep()}
      </div>
    </div>
  );
};

export default LoginModal;