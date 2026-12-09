import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookmarkIcon, CommentIcon, HeartIcon } from './icons'
import CommentsSheet from './CommentsSheet'

// Reusable feed for vertical reels
// Props:
// - items: Array of video items { _id, name, video, description, likeCount, savesCount, commentsCount, isLiked, isSaved, foodPartner }
// - onLike: (item) => void | Promise<void>   (like button hidden when omitted)
// - onSave: (item) => void | Promise<void>   (save button hidden when omitted)
// - onEndReached: () => void   called when the viewer gets close to the last item
// - hasMore: boolean           whether onEndReached can load anything
// - emptyMessage: string
// - emptyAction: optional node rendered under the empty message
const PREFETCH_DISTANCE = 2

const ReelFeed = ({ items = [], onLike, onSave, onEndReached, hasMore = false, emptyMessage = 'No videos yet.', emptyAction = null }) => {
  const videoRefs = useRef(new Map())
  const endRef = useRef({ onEndReached, hasMore, count: items.length })
  endRef.current = { onEndReached, hasMore, count: items.length }
  const [ muted, setMuted ] = useState(true)
  const [ commentsFor, setCommentsFor ] = useState(null)
  const [ commentCounts, setCommentCounts ] = useState({})

  const closeComments = useCallback(() => setCommentsFor(null), [])
  const updateCommentCount = useCallback((foodId, count) => {
    setCommentCounts((prev) => ({ ...prev, [ foodId ]: count }))
  }, [])

  const commentCount = (item) =>
    commentCounts[ item._id ] ?? item.commentsCount ?? (Array.isArray(item.comments) ? item.comments.length : 0)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const video = entry.target
          if (!(video instanceof HTMLVideoElement)) return
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            video.play().catch(() => { /* ignore autoplay errors */ })
            const { onEndReached: loadMore, hasMore: more, count } = endRef.current
            if (loadMore && more && Number(video.dataset.index) >= count - PREFETCH_DISTANCE) loadMore()
          } else {
            video.pause()
          }
        })
      },
      { threshold: [ 0, 0.25, 0.6, 0.9, 1 ] }
    )

    videoRefs.current.forEach((vid) => observer.observe(vid))
    return () => observer.disconnect()
  }, [ items ])

  useEffect(() => {
    videoRefs.current.forEach((vid) => { vid.muted = muted })
  }, [ muted, items ])

  const setVideoRef = (id) => (el) => {
    if (!el) { videoRefs.current.delete(id); return }
    videoRefs.current.set(id, el)
  }

  const togglePlay = (e) => {
    const video = e.currentTarget
    if (video.paused) video.play().catch(() => {})
    else video.pause()
  }

  return (
    <div className="reels-page">
      <div className="reels-feed" role="list">
        {items.length === 0 && (
          <div className="empty-state">
            <p>{emptyMessage}</p>
            {emptyAction}
          </div>
        )}

        {items.map((item, index) => (
          <section key={item._id} className="reel" role="listitem">
            <video
              ref={setVideoRef(item._id)}
              data-index={index}
              className="reel-video"
              src={item.video}
              muted
              playsInline
              loop
              preload="metadata"
              onClick={togglePlay}
            />

            <div className="reel-overlay">
              <div className="reel-overlay-gradient" aria-hidden="true" />
              <div className="reel-actions">
                {onLike && (
                  <div className="reel-action-group">
                    <button
                      onClick={() => onLike(item)}
                      className={`reel-action ${item.isLiked ? 'is-liked' : ''}`}
                      aria-label={item.isLiked ? 'Unlike' : 'Like'}
                      aria-pressed={Boolean(item.isLiked)}
                    >
                      <HeartIcon fill={item.isLiked ? 'currentColor' : 'none'} />
                    </button>
                    <div className="reel-action__count">{item.likeCount ?? item.likesCount ?? item.likes ?? 0}</div>
                  </div>
                )}

                {onSave && (
                  <div className="reel-action-group">
                    <button
                      className={`reel-action ${item.isSaved ? 'is-saved' : ''}`}
                      onClick={() => onSave(item)}
                      aria-label={item.isSaved ? 'Remove from saved' : 'Save'}
                      aria-pressed={Boolean(item.isSaved)}
                    >
                      <BookmarkIcon fill={item.isSaved ? 'currentColor' : 'none'} />
                    </button>
                    <div className="reel-action__count">{item.savesCount ?? item.bookmarks ?? item.saves ?? 0}</div>
                  </div>
                )}

                <div className="reel-action-group">
                  <button className="reel-action" onClick={() => setCommentsFor(item)} aria-label="Comments">
                    <CommentIcon />
                  </button>
                  <div className="reel-action__count">{commentCount(item)}</div>
                </div>

                <div className="reel-action-group">
                  <button
                    className="reel-action"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    aria-pressed={!muted}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M11 5 6 9H2v6h4l5 4V5z" />
                      {muted
                        ? <path d="m23 9-6 6M17 9l6 6" />
                        : <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />}
                    </svg>
                  </button>
                  <div className="reel-action__count">{muted ? 'Muted' : 'Sound'}</div>
                </div>
              </div>

              <div className="reel-content">
                {item.name && <h2 className="reel-title">{item.name}</h2>}
                {item.description && (
                  <p className="reel-description" title={item.description}>{item.description}</p>
                )}
                {item.foodPartner && (
                  <Link className="reel-btn" to={'/food-partner/' + item.foodPartner} aria-label="Visit store">Visit store</Link>
                )}
              </div>
            </div>
          </section>
        ))}
      </div>

      {commentsFor && (
        <CommentsSheet food={commentsFor} onClose={closeComments} onCountChange={updateCommentCount} />
      )}
    </div>
  )
}

export default ReelFeed
