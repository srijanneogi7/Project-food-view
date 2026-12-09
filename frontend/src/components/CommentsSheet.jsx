import React, { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { Link } from 'react-router-dom'
import { getErrorMessage, useAuth } from '../context/AuthContext'
import '../styles/comments.css'

const MAX_LENGTH = 500
const PAGE_SIZE = 20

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
// Customers comment; the partner who owns the dish can reply and remove comments on it.
const CommentsSheet = ({ food, onClose, onCountChange }) => {
  const { isUser, isFoodPartner, account } = useAuth()
  const [ comments, setComments ] = useState([])
  const [ nextCursor, setNextCursor ] = useState(null)
  const [ loading, setLoading ] = useState(true)
  const [ loadingOlder, setLoadingOlder ] = useState(false)
  const [ loadError, setLoadError ] = useState('')
  const [ text, setText ] = useState('')
  const [ posting, setPosting ] = useState(false)
  const [ postError, setPostError ] = useState('')
  const [ deletingId, setDeletingId ] = useState(null)
  const inputRef = useRef(null)
  const closeRef = useRef(null)

  const isDishOwner = isFoodPartner && Boolean(account?._id) && String(food.foodPartner) === account._id
  const canPost = isUser || isDishOwner

  const isAuthor = (comment) =>
    Boolean(account?._id) &&
    comment.author?._id === account._id &&
    comment.author?.type === (isUser ? 'user' : 'food-partner')

  useEffect(() => {
    let cancelled = false
    axios.get(`/api/food/${food._id}/comments`, { params: { limit: PAGE_SIZE }, withCredentials: true })
      .then((response) => {
        if (cancelled) return
        setComments(response.data.comments)
        setNextCursor(response.data.nextCursor ?? null)
      })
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

  const loadOlder = async () => {
    if (!nextCursor || loadingOlder) return
    setLoadingOlder(true)
    try {
      const response = await axios.get(`/api/food/${food._id}/comments`, {
        params: { limit: PAGE_SIZE, before: nextCursor },
        withCredentials: true,
      })
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c._id))
        return [ ...prev, ...response.data.comments.filter((c) => !seen.has(c._id)) ]
      })
      setNextCursor(response.data.nextCursor ?? null)
    } catch (err) {
      setPostError(getErrorMessage(err, 'Could not load older comments.'))
    } finally {
      setLoadingOlder(false)
    }
  }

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
              const isStore = comment.author?.type === 'food-partner'
              const canDelete = isAuthor(comment) || isDishOwner
              return (
                <li key={comment._id} className={`comment ${isStore ? 'comment--store' : ''}`}>
                  <span className="comment-avatar" aria-hidden="true">{initial(comment.author?.name)}</span>
                  <div className="comment-main">
                    <div className="comment-meta">
                      <span className="comment-author">{comment.author?.name || 'User'}</span>
                      {isStore && <span className="comment-badge">Store</span>}
                      <time className="comment-time" dateTime={comment.createdAt}>{timeAgo(comment.createdAt)}</time>
                    </div>
                    <p className="comment-text">{comment.text}</p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      className="comment-delete"
                      onClick={() => handleDelete(comment)}
                      disabled={deletingId === comment._id}
                      aria-label={isAuthor(comment) ? 'Delete comment' : 'Remove comment'}
                    >
                      {deletingId === comment._id ? '…' : (isAuthor(comment) ? 'Delete' : 'Remove')}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>

          {nextCursor && !loading && (
            <button type="button" className="comments-more" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? 'Loading…' : 'Load older comments'}
            </button>
          )}
        </div>

        <footer className="comments-footer">
          {postError && <p className="form-alert" role="alert">{postError}</p>}
          {canPost ? (
            <form className="comments-form" onSubmit={handleSubmit}>
              <label htmlFor="comment-input" className="visually-hidden">
                {isDishOwner ? 'Reply as your store' : 'Add a comment'}
              </label>
              <textarea
                id="comment-input"
                ref={inputRef}
                className="comments-input"
                rows={1}
                placeholder={isDishOwner ? 'Reply as your store…' : 'Add a comment…'}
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
              {isFoodPartner
                ? 'Partners can reply only on their own dishes.'
                : <>Only customers can comment. <Link to="/user/login">Log in as a customer</Link></>}
            </p>
          )}
          {canPost && remaining <= 50 && (
            <p className={`comments-count ${remaining <= 0 ? 'is-limit' : ''}`}>{remaining} characters left</p>
          )}
        </footer>
      </aside>
    </div>
  )
}

export default CommentsSheet
