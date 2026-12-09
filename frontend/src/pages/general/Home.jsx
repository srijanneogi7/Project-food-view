import React, { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios';
import { Link } from 'react-router-dom'
import '../../styles/reels.css'
import '../../styles/home.css'
import ReelFeed from '../../components/ReelFeed'
import TopBar from '../../components/TopBar'
import BottomNav from '../../components/BottomNav'
import { getErrorMessage, useAuth } from '../../context/AuthContext'

const PAGE_SIZE = 10

const Welcome = () => (
    <main className="welcome">
        <section className="welcome__hero">
            <span className="welcome__badge">Short food videos near you</span>
            <h1 className="welcome__title">Discover your next meal, one reel at a time.</h1>
            <p className="welcome__subtitle">
                Scroll through dishes from local kitchens, like and save the ones you love,
                and visit the store behind every video.
            </p>
        </section>

        <section className="welcome__cards" aria-label="Get started">
            <article className="welcome-card">
                <h2 className="welcome-card__title">I&apos;m hungry</h2>
                <p className="welcome-card__text">Watch food videos, save favourites, and find stores.</p>
                <div className="welcome-card__actions">
                    <Link to="/user/register" className="btn btn--primary btn--lg btn--block">Create account</Link>
                    <Link to="/user/login" className="btn btn--light btn--lg btn--block">Log in</Link>
                </div>
            </article>

            <article className="welcome-card">
                <h2 className="welcome-card__title">I run a food business</h2>
                <p className="welcome-card__text">Upload videos of your dishes and reach new customers.</p>
                <div className="welcome-card__actions">
                    <Link to="/food-partner/register" className="btn btn--primary btn--lg btn--block">Register as partner</Link>
                    <Link to="/food-partner/login" className="btn btn--light btn--lg btn--block">Partner login</Link>
                </div>
            </article>
        </section>
    </main>
)

const Home = () => {
    const { loading: authLoading, isLoggedIn, isUser, isFoodPartner, account, refresh } = useAuth()
    const [ videos, setVideos ] = useState([])
    const [ nextCursor, setNextCursor ] = useState(null)
    const [ loading, setLoading ] = useState(true)
    const [ error, setError ] = useState('')
    const loadingMoreRef = useRef(false)
    const accountId = account?._id

    useEffect(() => {
        if (!isLoggedIn) return
        setLoading(true)
        axios.get("/api/food", { params: { limit: PAGE_SIZE }, withCredentials: true })
            .then(response => {
                setVideos(response.data.foodItems)
                setNextCursor(response.data.nextCursor ?? null)
                setError('')
            })
            .catch((err) => setError(getErrorMessage(err, 'Could not load videos.')))
            .finally(() => setLoading(false))
    }, [ isLoggedIn, accountId ])

    const loadMore = useCallback(async () => {
        if (!nextCursor || loadingMoreRef.current) return
        loadingMoreRef.current = true
        try {
            const response = await axios.get("/api/food", { params: { limit: PAGE_SIZE, cursor: nextCursor }, withCredentials: true })
            setVideos((prev) => {
                const seen = new Set(prev.map((v) => v._id))
                return [ ...prev, ...response.data.foodItems.filter((v) => !seen.has(v._id)) ]
            })
            setNextCursor(response.data.nextCursor ?? null)
        } catch {
            // the next scroll near the end retries
        } finally {
            loadingMoreRef.current = false
        }
    }, [ nextCursor ])

    function handleActionError(err) {
        const status = err?.response?.status
        if (status === 401 || status === 403) refresh()
    }

    async function likeVideo(item) {
        try {
            const response = await axios.post("/api/food/like", { foodId: item._id }, { withCredentials: true })
            const { liked, likeCount } = response.data
            setVideos((prev) => prev.map((v) => v._id === item._id ? { ...v, isLiked: liked, likeCount } : v))
        } catch (err) {
            handleActionError(err)
        }
    }

    async function saveVideo(item) {
        try {
            const response = await axios.post("/api/food/save", { foodId: item._id }, { withCredentials: true })
            const { saved, savesCount } = response.data
            setVideos((prev) => prev.map((v) => v._id === item._id ? { ...v, isSaved: saved, savesCount } : v))
        } catch (err) {
            handleActionError(err)
        }
    }

    if (authLoading) {
        return <div className="reels-page"><div className="empty-state"><p>Loading…</p></div></div>
    }

    if (!isLoggedIn) {
        return (
            <>
                <TopBar variant="overlay" />
                <Welcome />
                <BottomNav />
            </>
        )
    }

    const emptyAction = isFoodPartner
        ? <Link to="/create-food" className="btn btn--primary btn--lg">Upload your first video</Link>
        : null

    return (
        <>
            <TopBar variant="overlay" />
            <ReelFeed
                items={loading ? [] : videos}
                onLike={isUser ? likeVideo : undefined}
                onSave={isUser ? saveVideo : undefined}
                onEndReached={loadMore}
                hasMore={Boolean(nextCursor)}
                emptyMessage={loading ? 'Loading videos…' : (error || 'No videos available yet.')}
                emptyAction={loading ? null : emptyAction}
            />
            <BottomNav />
        </>
    )
}

export default Home
