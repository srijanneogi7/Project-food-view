import React, { useState, useEffect } from 'react'
import '../../styles/profile.css'
import { Link, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import TopBar from '../../components/TopBar'
import BottomNav from '../../components/BottomNav'
import SignInPrompt from '../../components/SignInPrompt'
import { ArrowLeftIcon, HeartIcon, PlusIcon } from '../../components/icons'
import { getErrorMessage, useAuth } from '../../context/AuthContext'

const initials = (name = '') =>
    name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[ 0 ].toUpperCase()).join('') || '?'

const Profile = () => {
    const { id } = useParams()
    const navigate = useNavigate()
    const { loading: authLoading, isLoggedIn, isFoodPartner, account } = useAuth()
    const [ profile, setProfile ] = useState(null)
    const [ videos, setVideos ] = useState([])
    const [ loading, setLoading ] = useState(true)
    const [ error, setError ] = useState('')

    useEffect(() => {
        if (!isLoggedIn) return
        setLoading(true)
        axios.get(`/api/food-partner/${id}`, { withCredentials: true })
            .then(response => {
                setProfile(response.data.foodPartner)
                setVideos(response.data.foodPartner.foodItems)
                setError('')
            })
            .catch((err) => setError(getErrorMessage(err, 'Could not load this store.')))
            .finally(() => setLoading(false))
    }, [ id, isLoggedIn ])

    if (authLoading) return <div className="page-shell"><TopBar /></div>

    if (!isLoggedIn) {
        return (
            <SignInPrompt
                title="Log in to view this store"
                message="Create a free account to see the store's menu videos."
            />
        )
    }

    const isOwnStore = isFoodPartner && account?._id === id
    const totalLikes = videos.reduce((sum, v) => sum + (v.likeCount ?? 0), 0)
    const totalSaves = videos.reduce((sum, v) => sum + (v.savesCount ?? 0), 0)

    const playPreview = (e) => e.currentTarget.play().catch(() => {})
    const stopPreview = (e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0 }
    const onlyMouse = (handler) => (e) => { if (e.pointerType === 'mouse') handler(e) }

    return (
        <div className="page-shell">
            <TopBar />
            <main className="profile-page">
                <button type="button" className="back-link" onClick={() => navigate(-1)}>
                    <ArrowLeftIcon size={16} /> Back
                </button>

                {loading && <p className="profile-status">Loading store…</p>}
                {!loading && error && (
                    <div className="notice">
                        <h2>Store unavailable</h2>
                        <p>{error}</p>
                        <Link to="/" className="btn btn--primary">Back to home</Link>
                    </div>
                )}

                {!loading && !error && profile && (
                    <>
                        <section className="profile-header">
                            <div className="profile-meta">
                                <div className="profile-avatar" aria-hidden="true">{initials(profile.name)}</div>

                                <div className="profile-info">
                                    <h1 className="profile-business">{profile.name}</h1>
                                    {profile.address && <p className="profile-address">{profile.address}</p>}
                                    <p className="profile-contact">
                                        {profile.contactName}
                                        {profile.phone && <> · <a href={`tel:${profile.phone}`}>{profile.phone}</a></>}
                                    </p>
                                </div>

                                {isOwnStore && (
                                    <Link to="/create-food" className="btn btn--primary profile-upload">
                                        <PlusIcon size={18} /> Upload video
                                    </Link>
                                )}
                            </div>

                            <div className="profile-stats" role="list" aria-label="Stats">
                                <div className="profile-stat" role="listitem">
                                    <span className="profile-stat-value">{videos.length}</span>
                                    <span className="profile-stat-label">videos</span>
                                </div>
                                <div className="profile-stat" role="listitem">
                                    <span className="profile-stat-value">{totalLikes}</span>
                                    <span className="profile-stat-label">likes</span>
                                </div>
                                <div className="profile-stat" role="listitem">
                                    <span className="profile-stat-value">{totalSaves}</span>
                                    <span className="profile-stat-label">saves</span>
                                </div>
                            </div>
                        </section>

                        {videos.length === 0 ? (
                            <div className="notice">
                                <h2>No videos yet</h2>
                                <p>{isOwnStore ? 'Upload your first dish video to appear in the feed.' : "This store hasn't posted any videos yet."}</p>
                                {isOwnStore && <Link to="/create-food" className="btn btn--primary">Upload video</Link>}
                            </div>
                        ) : (
                            <section className="profile-grid" aria-label="Videos">
                                {videos.map((v) => (
                                    <figure key={v._id} className="profile-grid-item">
                                        <video
                                            className="profile-grid-video"
                                            src={v.video}
                                            muted
                                            loop
                                            playsInline
                                            preload="metadata"
                                            onPointerEnter={onlyMouse(playPreview)}
                                            onPointerLeave={onlyMouse(stopPreview)}
                                            onClick={(e) => (e.currentTarget.paused ? playPreview(e) : stopPreview(e))}
                                        />
                                        <figcaption className="profile-grid-caption">
                                            <span className="profile-grid-name">{v.name}</span>
                                            <span className="profile-grid-likes"><HeartIcon size={14} /> {v.likeCount ?? 0}</span>
                                        </figcaption>
                                    </figure>
                                ))}
                            </section>
                        )}
                    </>
                )}
            </main>
            <BottomNav />
        </div>
    )
}

export default Profile
