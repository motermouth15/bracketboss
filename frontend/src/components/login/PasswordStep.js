import React, { useState, useEffect } from 'react';
import { FaArrowLeft } from 'react-icons/fa';

const PasswordStep = ({ username, onLogin, onBack, error }) => {
    const [password, setPassword] = useState('');

    useEffect(() => {
        const input = document.getElementById('password-input');
        if (input) input.focus();
    }, []);

    const handleSubmit = (e) => {
        e.preventDefault();
        onLogin(username, password);
    };

    return (
        <div className="login-step">
            <button className="back-button" onClick={onBack} aria-label="Back to User Selection">
                <FaArrowLeft />
            </button>
            <h3>Enter Password for {username}</h3>
            <form onSubmit={handleSubmit} className="login-form">
                <div className="form-group">
                    <label htmlFor="password-input">Password</label>
                    <input
                        id="password-input"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                    />
                </div>
                {error && <p className="message message-error">{error}</p>}
                <button type="submit" className="button-primary">Login</button>
            </form>
        </div>
    );
};

export default PasswordStep;
