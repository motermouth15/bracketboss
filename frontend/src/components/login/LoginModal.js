import React, { useState, useEffect } from 'react';
import axios from 'axios';
import DepartmentStep from './DepartmentStep';
import UserStep from './UserStep';
import PasswordStep from './PasswordStep';
import './LoginModal.css';

const API_URL = '/api';

const LoginModal = ({ onLoginSuccess, onClose }) => {
    const [step, setStep] = useState('department'); // department, user, password
    const [departments, setDepartments] = useState([]);
    const [usersInDept, setUsersInDept] = useState([]);
    const [selectedDept, setSelectedDept] = useState('');
    const [selectedUserId, setSelectedUserId] = useState(null);
    const [selectedUsername, setSelectedUsername] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchDepartments = async () => {
            try {
                setLoading(true);
                const res = await axios.get(`${API_URL}/departments`);
                setDepartments(res.data);
            } catch (err) {
                setError('Could not load departments. Please try again later.');
            } finally {
                setLoading(false);
            }
        };
        fetchDepartments();
    }, []);

    const handleSelectDepartment = async (departmentName) => {
        try {
            setLoading(true);
            setError('');
            setSelectedDept(departmentName);
            const res = await axios.get(`${API_URL}/users/by-department/${departmentName}`);
            setUsersInDept(res.data);
            setStep('user');
        } catch (err) {
            setError('Could not load users for this department.');
        } finally {
            setLoading(false);
        }
    };

    const handleSelectUser = async (userId) => {
        try {
            setLoading(true);
            setError('');
            setSelectedUserId(userId);
            const res = await axios.post(`${API_URL}/login/user-select`, { userId });
            if (res.data.passwordRequired) {
                setSelectedUsername(res.data.username);
                setStep('password');
            } else {
                onLoginSuccess(res.data.user);
            }
        } catch (err) {
            setError(err.response?.data?.message || 'An error occurred.');
        } finally {
            setLoading(false);
        }
    };

    const handlePasswordLogin = async (username, password) => {
        try {
            setLoading(true);
            setError('');
            const res = await axios.post(`${API_URL}/login`, { username, password });
            onLoginSuccess(res.data.user);
        } catch (err) {
            setError(err.response?.data?.message || 'Login failed.');
        } finally {
            setLoading(false);
        }
    };

    const renderStep = () => {
        if (loading) return <p className="message">Loading...</p>;
        if (error && step === 'department') return <p className="message message-error">{error}</p>;

        switch (step) {
            case 'user':
                return <UserStep users={usersInDept} onSelectUser={handleSelectUser} onBack={() => setStep('department')} />;
            case 'password':
                return <PasswordStep username={selectedUsername} onLogin={handlePasswordLogin} onBack={() => setStep('user')} error={error} />;
            case 'department':
            default:
                return <DepartmentStep departments={departments} onSelectDepartment={handleSelectDepartment} />;
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content login-modal" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose} aria-label="Close">&times;</button>
                {renderStep()}
            </div>
        </div>
    );
};

export default LoginModal;
