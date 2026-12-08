import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeftIcon } from './icons'
import '../styles/auth-shared.css'

// Shared wrapper for login / register screens
const AuthLayout = ({ titleId, title, subtitle, children }) => (
  <div className="auth-page-wrapper">
    <div className="auth-card" role="region" aria-labelledby={titleId}>
      <Link to="/" className="back-link">
        <ArrowLeftIcon size={16} /> Back to home
      </Link>
      <header>
        <h1 id={titleId} className="auth-title">{title}</h1>
        {subtitle && <p className="auth-subtitle">{subtitle}</p>}
      </header>
      {children}
    </div>
  </div>
)

export default AuthLayout
