import React from 'react';
import { FaGithub } from 'react-icons/fa';
import './Footer.css';

const Footer = () => {
    // Using a dynamic year is best practice, but you can hardcode "2025" if you prefer.
    const currentYear = new Date().getFullYear();

    return (
        <footer className="app-footer">
            <span>© {currentYear} <a href="https://hewserv.com/">hewserv.com</a></span>
            <span className="footer-separator">|</span>
            <a href="https://github.com/motermouth15" target="_blank" rel="noopener noreferrer" aria-label="GitHub Profile">
                <FaGithub className="github-icon" />
            </a>
        </footer>
    );
};

export default Footer;
