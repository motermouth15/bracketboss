import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { FaArrowLeft } from 'react-icons/fa';

const API_URL = '/api';

const LoginModal = ({ onClose, onLoginSuccess }) => {
  const [step, setStep] = useState('departments'); // departments, users, password
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [password, setPassword] = useState('');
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

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const { data } = await axios.post(`${API_URL}/login`, { username: selectedUser.username, password });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed.');
    }
    setIsLoading(false);
  };

  const BackButton = ({ toStep }) => (
    <button className="modal-back-button" onClick={() => setStep(toStep)} aria-label="Go back">
      <FaArrowLeft />
    </button>
  );

  const renderStep = () => {
    if (isLoading) return <div className="login-loader">Loading...</div>;

    switch (step) {
      case 'users':
        return (
          <>
            <BackButton toStep="departments" />
            <h2>Select Your Name</h2>
            <ul className="login-list">
              {users.map(user => (
                <li key={user.id}>
                  <button onClick={() => handleUserSelect(user)}>{user.name}</button>
                </li>
              ))}
            </ul>
          </>
        );
      case 'password':
        return (
          <>
            <BackButton toStep="users" />
            <h2>Enter Password for {selectedUser.name}</h2>
            <form onSubmit={handlePasswordSubmit} className="login-password-form">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoFocus
                required
              />
              <button type="submit">Login</button>
            </form>
          </>
        );
      case 'departments':
      default:
        return (
          <>
            <h2>Select Your Department</h2>
            <ul className="login-list">
              {departments.map(dept => (
                <li key={dept}>
                  <button onClick={() => handleDepartmentSelect(dept)}>{dept}</button>
                </li>
              ))}
            </ul>
          </>
        );
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <button className="close-button" onClick={onClose}>&times;</button>
        {error && <p className="message">{error}</p>}
        {renderStep()}
      </div>
    </div>
  );
};

export default LoginModal;
