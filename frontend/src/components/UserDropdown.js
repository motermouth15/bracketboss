import React, { useState, useRef, useEffect } from 'react';
import { FaChevronDown } from 'react-icons/fa';
import './UserDropdown.css';

const UserDropdown = ({ user, onLogout, onChangePassword }) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Close dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const handleLogout = () => {
        setIsOpen(false);
        onLogout();
    };

    const handleChangePassword = () => {
        setIsOpen(false);
        onChangePassword();
    };

    return (
        <div className="user-dropdown" ref={dropdownRef}>
            <button className="dropdown-toggle" onClick={() => setIsOpen(!isOpen)}>
                <span>{user.name}</span>
                <FaChevronDown className={`chevron-icon ${isOpen ? 'open' : ''}`} />
            </button>

            {isOpen && (
                <div className="dropdown-menu">
                    <button className="dropdown-item" onClick={handleChangePassword}>
                        Change Password
                    </button>
                    <button className="dropdown-item" onClick={handleLogout}>
                        Logout
                    </button>
                </div>
            )}
        </div>
    );
};

export default UserDropdown;

