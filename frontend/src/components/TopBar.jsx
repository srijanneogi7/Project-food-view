import React from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LogoutIcon } from './icons'
import '../styles/top-bar.css'

const navClass = ({ isActive }) => `top-bar__link ${isActive ? 'is-active' : ''}`

// variant "overlay" floats over the video feed; "solid" is for regular pages
const TopBar = ({ variant = 'solid' }) => {
  const { loading, isLoggedIn, isUser, isFoodPartner, account, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/')
  }

  const displayName = isUser ? account?.fullName?.split(' ')[ 0 ] : account?.name

  return (
    <header className={`top-bar top-bar--${variant}`}>
      <div className="top-bar__inner">
        <Link to="/" className="top-bar__brand" aria-label="Food View home">
          <span className="top-bar__logo" aria-hidden="true">FV</span>
          <span className="top-bar__brand-text">Food View</span>
        </Link>

        {!loading && (
          <nav className="top-bar__nav" aria-label="Main">
            <NavLink to="/" end className={navClass}>Home</NavLink>
            {isUser && <NavLink to="/saved" className={navClass}>Saved</NavLink>}
            {isFoodPartner && (
              <>
                <NavLink to="/create-food" className={navClass}>Upload</NavLink>
                <NavLink to={`/food-partner/${account?._id}`} className={navClass}>My store</NavLink>
              </>
            )}
            {!isLoggedIn && <NavLink to="/food-partner/login" className={navClass}>For partners</NavLink>}
          </nav>
        )}

        <div className="top-bar__actions">
          {!loading && !isLoggedIn && (
            <>
              <Link to="/user/login" className="btn btn--ghost">Log in</Link>
              <Link to="/register" className="btn btn--primary">Sign up</Link>
            </>
          )}

          {!loading && isLoggedIn && (
            <>
              {displayName && <span className="top-bar__greeting">Hi, {displayName}</span>}
              <button type="button" className="btn btn--ghost" onClick={handleLogout}>
                <LogoutIcon size={18} />
                <span className="top-bar__logout-text">Log out</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export default TopBar
