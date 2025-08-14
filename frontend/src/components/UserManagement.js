import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { FaTrash, FaUserShield, FaUser, FaArchive, FaUndo, FaPencilAlt } from 'react-icons/fa';
import './UserManagement.css';
import RenameUserModal from './RenameUserModal';

const API_URL = '/api';

// A modal for setting a password when promoting a user to admin
const SetPasswordModal = ({ user, onClose, onPasswordSet }) => {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!password) {
            setError('Password cannot be empty.');
            return;
        }
        setIsLoading(true);
        setError('');
        try {
            // Assumes an endpoint to promote a user and set their password
            await axios.put(`${API_URL}/users/${user.id}/promote`, { password });
            onPasswordSet(user.id);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to set password.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content" onClick={e => e.stopPropagation()}>
                <button className="close-button" onClick={onClose}>&times;</button>
                <h2>Set Password for {user.name}</h2>
                <p>To make this user an admin, you must set a password.</p>
                {error && <p className="message">{error}</p>}
                <form onSubmit={handleSubmit} className="password-form">
                    <input
                        type="password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Enter new password"
                        autoFocus
                        required
                    />
                    <button type="submit" disabled={isLoading}>
                        {isLoading ? 'Saving...' : 'Set Password & Make Admin'}
                    </button>
                </form>
            </div>
        </div>
    );
};


const UserManagement = () => {
    const [users, setUsers] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    
    const [message, setMessage] = useState('');
    const [newUsernames, setNewUsernames] = useState('');
    const [newUserDepartment, setNewUserDepartment] = useState('');
    const [userToPromote, setUserToPromote] = useState(null);
    const [userToRename, setUserToRename] = useState(null);

    const fetchUsersAndDepartments = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [usersRes, deptsRes] = await Promise.all([
                axios.get(`${API_URL}/users`),
                axios.get(`${API_URL}/departments`)
            ]);
            setUsers(usersRes.data);
            setDepartments(deptsRes.data);
            // Set default department only if it's not already set.
            // Using the functional form of setState avoids needing a dependency on newUserDepartment.
            setNewUserDepartment(currentDept => {
                if (currentDept || deptsRes.data.length === 0) {
                    return currentDept;
                }
                return deptsRes.data[0];
            });
        } catch (err) {
            setError('Failed to load user data. Please try again.');
            console.error(err);
        } finally {
            setLoading(false);
        }
    }, []); // This should only run once on mount, so the dependency array is empty.

    useEffect(() => {
        fetchUsersAndDepartments();
    }, [fetchUsersAndDepartments]);

    // Helper function to show temporary feedback messages
    const showTemporaryMessage = (msg) => {
        setMessage(msg);
        setTimeout(() => setMessage(''), 4000);
    };

    const handleCreateUsers = async (e) => {
        e.preventDefault();
        const usernames = newUsernames.split(',').map(name => name.trim()).filter(Boolean);
        if (usernames.length === 0) {
            showTemporaryMessage('Please enter at least one username.');
            return;
        }

        try {
            await axios.post(`${API_URL}/users/bulk-create`, {
                usernames,
                department: newUserDepartment
            });
            showTemporaryMessage('Users created successfully!');
            setNewUsernames('');
            fetchUsersAndDepartments();
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to create users.');
        }
    };

    const handleDeleteUser = async (userId) => {
        if (window.confirm('Are you sure you want to permanently delete this user? This cannot be undone.')) {
            try {
                await axios.delete(`${API_URL}/users/${userId}`);
                setUsers(prev => prev.filter(u => u.id !== userId));
            } catch (err) {
                showTemporaryMessage(err.response?.data?.message || `Failed to delete user.`);
            }
        }
    };

    const handleToggleArchive = async (userId, is_active) => {
        const action = is_active ? 'archive' : 'unarchive';
        const confirmText = is_active 
            ? 'Archiving a user will prevent them from logging in. Continue?'
            : 'Unarchiving a user will allow them to log in again. Continue?';
        
        if (window.confirm(confirmText)) {
            try {
                await axios.put(`${API_URL}/users/${userId}/${action}`);
                setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_active: !is_active } : u));
            } catch (err) {
                showTemporaryMessage(err.response?.data?.message || `Failed to ${action} user.`);
            }
        }
    };

    const handleToggleAdmin = async (user) => {
        if (user.is_admin) {
            if (window.confirm(`Are you sure you want to revoke admin rights for ${user.name}?`)) {
                try {
                    await axios.put(`${API_URL}/users/${user.id}/revoke-admin`);
                    setUsers(prev => prev.map(u => u.id === user.id ? { ...u, is_admin: false } : u));
                } catch (err) {
                    showTemporaryMessage(err.response?.data?.message || 'Failed to revoke admin rights.');
                }
            }
        } else {
            setUserToPromote(user);
        }
    };

    const handlePasswordSet = (userId) => {
        setUserToPromote(null);
        setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_admin: true } : u));
    };

    const handleUserRenamed = (updatedUser) => {
        setUsers(prev => prev.map(u => u.id === updatedUser.id ? updatedUser : u));
        setUserToRename(null);
        showTemporaryMessage('User renamed successfully!');
    };

    if (loading) return <div className="message">Loading user data...</div>;
    if (error) return <div className="message">{error}</div>;

    return (
        <div className="user-management-container">
            {message && <p className="message message-feedback">{message}</p>}
            {userToPromote && ( // Promote to Admin Modal
                <SetPasswordModal 
                    user={userToPromote} 
                    onClose={() => setUserToPromote(null)} 
                    onPasswordSet={handlePasswordSet}
                />
            )}
            {userToRename && ( // Rename User Modal
                <RenameUserModal
                    user={userToRename}
                    onClose={() => setUserToRename(null)}
                    onUserRenamed={handleUserRenamed}
                />
            )}

            <section className="create-user-section">
                <h2>Enroll New Users</h2>
                <form onSubmit={handleCreateUsers} className="create-user-form">
                    <div className="form-group">
                        <label htmlFor="usernames">Usernames (comma-separated)</label>
                        <textarea
                            id="usernames"
                            value={newUsernames}
                            onChange={e => setNewUsernames(e.target.value)}
                            placeholder="e.g., jsmith, adoe, mwhite"
                            rows="3"
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="department">Department</label>
                        <select
                            id="department"
                            value={newUserDepartment}
                            onChange={e => setNewUserDepartment(e.target.value)}
                            required
                        >
                            {departments.map(dept => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                    </div>
                    <button type="submit">Create Users</button>
                </form>
            </section>

            <section className="user-list-section">
                <h2>Manage Existing Users</h2>
                <table className="user-table">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Department</th>
                            <th>Status</th>
                            <th>Role</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map(user => (
                            <tr key={user.id}>
                                <td>{user.name}</td>
                                <td>{user.department}</td>
                                <td>
                                    <span className={`status-badge ${user.is_active ? 'status-active' : 'status-archived'}`}>
                                        {user.is_active ? 'Active' : 'Archived'}
                                    </span>
                                </td>
                                <td>{user.is_admin ? 'Admin' : 'User'}</td>
                                <td className="actions-cell">
                                    <button 
                                        title="Rename User"
                                        className="icon-button"
                                        onClick={() => setUserToRename(user)}>
                                        <FaPencilAlt />
                                    </button>
                                    <button 
                                        title={user.is_admin ? "Revoke Admin" : "Make Admin"} 
                                        className="icon-button" 
                                        onClick={() => handleToggleAdmin(user)}>
                                        {user.is_admin ? <FaUser /> : <FaUserShield />}
                                    </button>
                                    <button 
                                        title={user.is_active ? "Archive User" : "Unarchive User"} 
                                        className="icon-button" 
                                        onClick={() => handleToggleArchive(user.id, user.is_active)}>
                                        {user.is_active ? <FaArchive /> : <FaUndo />}
                                    </button>
                                    <button 
                                        title="Delete User" 
                                        className="icon-button danger" 
                                        onClick={() => handleDeleteUser(user.id)}>
                                        <FaTrash />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </section>
        </div>
    );
};

export default UserManagement;
