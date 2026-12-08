import React from 'react'
import { Link } from 'react-router-dom'
import TopBar from './TopBar'
import BottomNav from './BottomNav'
import '../styles/ui.css'

// Full page shown when the current account can't use a page
const SignInPrompt = ({ title, message, role = 'user' }) => {
  const loginPath = role === 'food-partner' ? '/food-partner/login' : '/user/login'
  const registerPath = role === 'food-partner' ? '/food-partner/register' : '/user/register'

  return (
    <div className="page-shell">
      <TopBar />
      <section className="notice">
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="notice__actions">
          <Link to={loginPath} className="btn btn--primary">Log in</Link>
          <Link to={registerPath} className="btn btn--ghost">Create account</Link>
        </div>
        <Link to="/" className="back-link">Back to home</Link>
      </section>
      <BottomNav />
    </div>
  )
}

export default SignInPrompt
