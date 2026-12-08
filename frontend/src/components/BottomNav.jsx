import React from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BookmarkIcon, HomeIcon, LoginIcon, PlusIcon, StoreIcon, UserIcon } from './icons'
import '../styles/bottom-nav.css'

const Item = ({ to, end, icon, label }) => (
  <NavLink to={to} end={end} className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}>
    <span className="bottom-nav__icon">{icon}</span>
    <span className="bottom-nav__label">{label}</span>
  </NavLink>
)

const BottomNav = () => {
  const { loading, isUser, isFoodPartner, account } = useAuth()

  if (loading) return null

  return (
    <nav className="bottom-nav" aria-label="Bottom">
      <div className="bottom-nav__inner">
        <Item to="/" end icon={<HomeIcon />} label="Home" />

        {isUser && <Item to="/saved" icon={<BookmarkIcon size={20} />} label="Saved" />}

        {isFoodPartner && (
          <>
            <Item to="/create-food" icon={<PlusIcon />} label="Upload" />
            <Item to={`/food-partner/${account?._id}`} icon={<StoreIcon />} label="My store" />
          </>
        )}

        {!isUser && !isFoodPartner && (
          <>
            <Item to="/user/login" icon={<LoginIcon />} label="Log in" />
            <Item to="/register" icon={<UserIcon />} label="Sign up" />
          </>
        )}
      </div>
    </nav>
  )
}

export default BottomNav
