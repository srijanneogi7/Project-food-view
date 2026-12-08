import React, { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { Link } from 'react-router-dom'
import { getErrorMessage, useAuth } from '../context/AuthContext'
import '../styles/comments.css'

const MAX_LENGTH = 500

const timeAgo = (date) => {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000))
  if (seconds < 60) return 'just now'
  const units = [ [ 'y', 31536000 ], [ 'mo', 2592000 ], [ 'w', 604800 ], [ 'd', 86400 ], [ 'h', 3600 ], [ 'm', 60 ] ]
  for (const [ label, size ] of units) {
    if (seconds >= size) return `${Math.floor(seconds / size)}${label} ago`
  }
  return 'just now'
}

const initial = (name = '') => name.trim().charAt(0).toUpperCase() || '?'

// Panel listing a video's comments. Slides up on phones, docks right on wider screens.
const CommentsSheet = ({ food, onClose, onCountChange }) => {
  const { isUser, account } = useAuth()
  const [ comments, setComments ] = useState([])
  const [ loading, setLoading ] = useState(true)
  const [ loadError, setLoadError ] = useState('')
  const [ text, setText ] = useState('')
  const [ posting, setPosting ] = useState(false)
  const [ postError, setPostError ] = useState('')
  const [ deletingId, setDeletingId ] = useState(null)
  const inputRef = useRef(null)
  const closeRef = useRef(null)

  useEffect(() => {
    let cancelled = false
    axios.get(`/api/food/${food._id}/comments`, { withCredentials: true })
      .then((response) => { if (!cancelled) setComments(response.data.comments) })
      .catch((err) => { if (!cancelled) setLoadError(getErrorMessage(err, 'Could not load comments.')) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [ food._id ])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    ;(inputRef.current || closeRef.current)?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [ onClose ])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || posting) return

    setPosting(true)
    setPostError('')
    try {
      const response = await axios.post(`/api/food/${food._id}/comments`, { text: trimmed }, { withCredentials: true })
      setComments((prev) => [ response.data.comment, ...prev ])
      onCountChange(food._id, response.data.commentsCount)
      setText('')
    } catch (err) {
      setPostError(getErrorMessage(err, 'Could not post your comment.'))
    } finally {
      setPosting(false)
    }
  }

  const handleDelete = async (comment) => {
    setDeletingId(comment._id)
    try {
      const response = await axios.delete(`/api/food/comments/${comment._id}`, { withCredentials: true })
      setComments((prev) => prev.filter((c) => c._id !== comment._id))
      onCountChange(food._id, response.data.commentsCount)
    } catch (err) {
      setPostError(getErrorMessage(err, 'Could not delete the comment.'))
    } finally {
      setDeletingId(null)
    }
  }

  const remaining = MAX_LENGTH - text.length

  return (
    <div className="comments-backdrop" onClick={onClose}>
      <aside
        className="comments-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="comments-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="comments-header">
          <span className="comments-handle" aria-hidden="true" />
          <div className="comments-heading">
            <h2 id="comments-title" className="comments-title">Comments</h2>
            {food.name && <p className="comments-subtitle">{food.name}</p>}
          </div>
          <button ref={closeRef} type="button" className="comments-close" onClick={onClose} aria-label="Close comments">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        <div className="comments-body">
          {loading && <p className="comments-status">Loading comments…</p>}
          {!loading && loadError && <p className="comments-status comments-status--error">{loadError}</p>}
          {!loading && !loadError && comments.length === 0 && (
            <p className="comments-status">No comments yet. {isUser ? 'Be the first to comment!' : ''}</p>
          )}

          <ul className="comments-list">
            {comments.map((comment) => {
              const isOwn = isUser && comment.user?._id === account?._id
              return (
                <li key={comment._id} className="comment">
                  <span className="comment-avatar" aria-hidden="true">{initial(comment.user?.fullName)}</span>
                  <div className="comment-main">
                    <div className="comment-meta">
                      <span className="comment-author">{comment.user?.fullName || 'User'}</span>
                      <time className="comment-time" dateTime={comment.createdAt}>{timeAgo(comment.createdAt)}</time>
                    </div>
                    <p className="comment-text">{comment.text}</p>
                  </div>
                  {isOwn && (
                    <button
                      type="button"
                      className="comment-delete"
                      onClick={() => handleDelete(comment)}
                      disabled={deletingId === comment._id}
                      aria-label="Delete comment"
                    >
                      {deletingId === comment._id ? '…' : 'Delete'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>

        <footer className="comments-footer">
          {postError && <p className="form-alert" role="alert">{postError}</p>}
          {isUser ? (
            <form className="comments-form" onSubmit={handleSubmit}>
              <label htmlFor="comment-input" className="visually-hidden">Add a comment</label>
              <textarea
                id="comment-input"
                ref={inputRef}
                className="comments-input"
                rows={1}
                placeholder="Add a comment…"
                value={text}
                maxLength={MAX_LENGTH}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) handleSubmit(e)
                }}
              />
              <button type="submit" className="btn btn--primary" disabled={!text.trim() || posting}>
                {posting ? 'Posting…' : 'Post'}
              </button>
            </form>
          ) : (
            <p className="comments-note">
              Only customers can comment. <Link to="/user/login">Log in as a customer</Link>
            </p>
          )}
          {isUser && remaining <= 50 && (
            <p className={`comments-count ${remaining <= 0 ? 'is-limit' : ''}`}>{remaining} characters left</p>
          )}
        </footer>
      </aside>
    </div>
  )
}

export default CommentsSheet
