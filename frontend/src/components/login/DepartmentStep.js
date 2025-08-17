import React from 'react';

const DepartmentStep = ({ departments, onSelectDepartment, onBack }) => {
    return (
        <div className="login-step">
            <h3>Select Your Department</h3>
            <ul className="login-selection-list">
                {departments.map(dept => (
                    <li key={dept.id}>
                        <button onClick={() => onSelectDepartment(dept.name)}>
                            {dept.name}
                        </button>
                    </li>
                ))}
            </ul>
            {/* The back button is optional, for a better UX if needed */}
        </div>
    );
};

export default DepartmentStep;

