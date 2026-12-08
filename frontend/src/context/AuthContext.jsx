import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import axios from 'axios'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [ session, setSession ] = useState({ role: null, account: null })
  const [ loading, setLoading ] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const response = await axios.get('/api/auth/me', { withCredentials: true })
      setSession({ role: response.data.role, account: response.data.account })
    } catch {
      setSession({ role: null, account: null })
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    const path = session.role === 'food-partner' ? '/api/auth/food-partner/logout' : '/api/auth/user/logout'
    try {
      await axios.get(path, { withCredentials: true })
    } finally {
      setSession({ role: null, account: null })
    }
  }, [ session.role ])

  useEffect(() => { refresh() }, [ refresh ])

  const value = {
    ...session,
    loading,
    isUser: session.role === 'user',
    isFoodPartner: session.role === 'food-partner',
    isLoggedIn: Boolean(session.role),
    refresh,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)

// eslint-disable-next-line react-refresh/only-export-components
export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') =>
  error?.response?.data?.message || fallback
