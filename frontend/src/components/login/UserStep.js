import React from 'react';

const UserStep = ({ users, onSelectUser, onBack }) => {
    return (
        <div className="login-step">
            <button className="back-button" onClick={onBack}>&larr; Back to Departments</button>
            <h3>Select Your Name</h3>
            {users.length > 0 ? (
                <ul className="login-selection-list">
                    {users.map(user => (
                        <li key={user.id}>
                            <button onClick={() => onSelectUser(user.id)}>
                                {user.name}
                            </button>
                        </li>
                    ))}
                </ul>
            ) : <p>No users found in this department.</p>}
        </div>
    );
};

export default UserStep;

