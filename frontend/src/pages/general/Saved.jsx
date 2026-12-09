import React, { useEffect, useState } from 'react'
import '../../styles/reels.css'
import axios from 'axios'
import { Link } from 'react-router-dom'
import ReelFeed from '../../components/ReelFeed'
import TopBar from '../../components/TopBar'
import BottomNav from '../../components/BottomNav'
import SignInPrompt from '../../components/SignInPrompt'
import { getErrorMessage, useAuth } from '../../context/AuthContext'

const Saved = () => {
    const { loading: authLoading, isUser } = useAuth()
    const [ videos, setVideos ] = useState([])
    const [ loading, setLoading ] = useState(true)
    const [ error, setError ] = useState('')

    useEffect(() => {
        if (!isUser) return
        axios.get("/api/food/save", { withCredentials: true })
            .then(response => {
                setVideos(response.data.savedFoods.map((item) => item.food))
            })
            .catch((err) => setError(getErrorMessage(err, 'Could not load saved videos.')))
            .finally(() => setLoading(false))
    }, [ isUser ])

    const likeVideo = async (item) => {
        try {
            const response = await axios.post("/api/food/like", { foodId: item._id }, { withCredentials: true })
            const { liked, likeCount } = response.data
            setVideos((prev) => prev.map((v) => v._id === item._id ? { ...v, isLiked: liked, likeCount } : v))
        } catch {
            // noop
        }
    }

    const removeSaved = async (item) => {
        try {
            const response = await axios.post("/api/food/save", { foodId: item._id }, { withCredentials: true })
            if (!response.data.saved) setVideos((prev) => prev.filter((v) => v._id !== item._id))
        } catch {
            // noop
        }
    }

    if (authLoading) {
        return <div className="reels-page"><div className="empty-state"><p>Loading…</p></div></div>
    }

    if (!isUser) {
        return (
            <SignInPrompt
                title="Log in to see saved videos"
                message="Save videos from the feed and they'll show up here."
            />
        )
    }

    return (
        <>
            <TopBar variant="overlay" />
            <ReelFeed
                items={loading ? [] : videos}
                onLike={likeVideo}
                onSave={removeSaved}
                emptyMessage={loading ? 'Loading saved videos…' : (error || 'No saved videos yet. Tap the bookmark on any video to save it.')}
                emptyAction={loading ? null : <Link to="/" className="btn btn--primary btn--lg">Browse videos</Link>}
            />
            <BottomNav />
        </>
    )
}

export default Saved
