import React, { useState } from 'react';

const AdminLoginStep = ({ onSubmit, onBack }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) return;
    onSubmit({ username, password });
  };

  return (
    <>
      <h2>Admin Login</h2>
      <form onSubmit={handleSubmit} className="login-password-form">
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          autoFocus
          required
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          required
        />
        <button type="submit">Login</button>
      </form>
      <button className="back-button" onClick={onBack}>Back to User Selection</button>
    </>
  );
};

export default AdminLoginStep;