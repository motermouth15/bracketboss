import React from 'react';
import { FaArrowLeft } from 'react-icons/fa';

const UserStep = ({ users, onSelectUser, onBack }) => {
    return (
        <div className="login-step">
            <button className="back-button" onClick={onBack} aria-label="Back to Departments">
                <FaArrowLeft />
            </button>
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
