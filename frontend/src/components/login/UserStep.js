import React from 'react';

const UserStep = ({ users, onSelect, onBack }) => (
  <>
    <h2>Select Your Name</h2>
    <ul className="login-list">
      {users.map(user => (
        <li key={user.id}>
          <button onClick={() => onSelect(user)}>{user.name}</button>
        </li>
      ))}
    </ul>
    <button className="back-button" onClick={onBack}>Back to Departments</button>
  </>
);

export default UserStep;