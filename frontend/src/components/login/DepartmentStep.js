import React from 'react';

const DepartmentStep = ({ departments, onSelect }) => (
  <>
    <h2>Select Your Department</h2>
    <ul className="login-list">
      {departments.map(dept => (
        <li key={dept}>
          <button onClick={() => onSelect(dept)}>{dept}</button>
        </li>
      ))}
    </ul>
  </>
);

export default DepartmentStep;