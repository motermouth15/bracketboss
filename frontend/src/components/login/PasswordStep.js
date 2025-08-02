import React, { useState } from 'react';

const PasswordStep = ({ user, onSubmit, onBack }) => {
  const [password, setPassword] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    // Don't submit if password is empty, though the 'required' attribute helps
    if (!password.trim()) return;
    onSubmit(password);
  };

  return (
    <>
      <h2>Enter Password for {user.name}</h2>
      <form onSubmit={handleSubmit} className="login-password-form">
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
      <button className="back-button" onClick={onBack}>Back to User List</button>
    </>
  );
};

export default PasswordStep;