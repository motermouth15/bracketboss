import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { FaTrash, FaUserShield, FaUser, FaArchive, FaUndo, FaPencilAlt } from 'react-icons/fa';
import './UserManagement.css';
import RenameUserModal from './RenameUserModal'; // For renaming users
import SetPasswordModal from './SetPasswordModal';
import RenameDepartmentModal from './RenameDepartmentModal';

const API_URL = '/api';

const UserManagement = () => {
    const [users, setUsers] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    
    const [message, setMessage] = useState('');
    const [newUsernames, setNewUsernames] = useState('');
    const [newUserDepartment, setNewUserDepartment] = useState('');
    const [newDepartmentName, setNewDepartmentName] = useState(''); // For creating a new department
    const [userToPromote, setUserToPromote] = useState(null);
    const [userToRename, setUserToRename] = useState(null);
    const [departmentToRename, setDepartmentToRename] = useState(null);

    const fetchUsersAndDepartments = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [usersRes, deptsRes] = await Promise.all([
                axios.get(`${API_URL}/users`),
                axios.get(`${API_URL}/departments`)
            ]);
            setUsers(usersRes.data);
            // Log the raw department data to help debug its structure
            console.log('Departments data from API:', deptsRes.data);
            setDepartments(deptsRes.data);
            // Set default department only if it's not already set.
            // Using the functional form of setState avoids needing a dependency on newUserDepartment.
            setNewUserDepartment(currentDept => {
                if (currentDept || deptsRes.data.length === 0) {
                    return currentDept;
                }
                return deptsRes.data[0].name;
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

    const handleCreateDepartment = async (e) => {
        e.preventDefault();
        if (!newDepartmentName.trim()) {
            showTemporaryMessage('Please enter a department name.');
            return;
        }
        try {
            // Assuming a POST endpoint to create a department
            await axios.post(`${API_URL}/departments`, { name: newDepartmentName.trim() });
            showTemporaryMessage('Department created successfully!');
            setNewDepartmentName('');
            fetchUsersAndDepartments(); // Refresh the list
        } catch (err) {
            showTemporaryMessage(err.response?.data?.message || 'Failed to create department.');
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

    const handleDeleteDepartment = async (departmentId, departmentName) => {
        const confirmText = `Are you sure you want to delete the "${departmentName}" department? Any users in this department will be unassigned.`;
        if (window.confirm(confirmText)) {
            try {
                await axios.delete(`${API_URL}/departments/${departmentId}`);
                showTemporaryMessage('Department deleted successfully!');
                fetchUsersAndDepartments(); // Refetch all data to ensure consistency
            } catch (err) {
                showTemporaryMessage(err.response?.data?.message || 'Failed to delete department.');
            }
        }
    }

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

    const handleDepartmentRenamed = () => {
        setDepartmentToRename(null);
        showTemporaryMessage('Department renamed successfully!');
        // Refetch all data to ensure consistency
        fetchUsersAndDepartments();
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
                    departments={departments}
                    onClose={() => setUserToRename(null)}
                    onUserRenamed={handleUserRenamed}
                />
            )}
            {departmentToRename && ( // Rename Department Modal
                <RenameDepartmentModal
                    departmentName={departmentToRename}
                    onClose={() => setDepartmentToRename(null)}
                    onDepartmentRenamed={handleDepartmentRenamed}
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
                        <input
                            list="department-list"
                            id="department"
                            value={newUserDepartment}
                            onChange={e => setNewUserDepartment(e.target.value)}
                            placeholder="Select or type a new department"
                            required
                        />
                        <datalist id="department-list">
                            {departments.map(dept => (
                                <option key={dept.id} value={dept.name} />
                            ))}
                        </datalist>
                    </div>
                    <button type="submit">Create Users</button>
                </form>
            </section>

            <section className="department-management-section">
                <h2>Manage Departments</h2>
                <form onSubmit={handleCreateDepartment} className="add-department-form">
                    <input
                        type="text"
                        value={newDepartmentName}
                        onChange={(e) => setNewDepartmentName(e.target.value)}
                        placeholder="Create a new department"
                        required
                    />
                    <button type="submit">Add Department</button>
                </form>
                <ul className="department-list">
                    {departments.map(dept => (
                        <li key={dept.id} className="department-item">
                            <span>{dept.name}</span>
                            <div className="department-actions">
                                <button
                                    title={`Rename ${dept.name}`}
                                    className="icon-button"
                                    onClick={() => setDepartmentToRename(dept.name)}
                                >
                                    <FaPencilAlt />
                                </button>
                                <button title={`Delete ${dept.name}`} className="icon-button danger" onClick={() => handleDeleteDepartment(dept.id, dept.name)}>
                                    <FaTrash />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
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
