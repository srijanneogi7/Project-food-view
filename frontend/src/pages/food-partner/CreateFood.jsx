import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import '../../styles/create-food.css';
import { useNavigate } from 'react-router-dom';
import TopBar from '../../components/TopBar';
import BottomNav from '../../components/BottomNav';
import SignInPrompt from '../../components/SignInPrompt';
import { getErrorMessage, useAuth } from '../../context/AuthContext';

const MAX_VIDEO_MB = 50;
const ALLOWED_VIDEO_TYPES = [ 'video/mp4', 'video/webm', 'video/quicktime' ];

const videoFileProblem = (file) => {
    if (!ALLOWED_VIDEO_TYPES.includes(file.type)) return 'Please choose an MP4, WebM, or MOV video.';
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) return `That video is too large. The limit is ${MAX_VIDEO_MB} MB.`;
    return '';
};

const CreateFood = () => {
    const { loading: authLoading, isFoodPartner, account } = useAuth();
    const [ submitting, setSubmitting ] = useState(false);
    const [ submitError, setSubmitError ] = useState('');
    const [ name, setName ] = useState('');
    const [ description, setDescription ] = useState('');
    const [ videoFile, setVideoFile ] = useState(null);
    const [ videoURL, setVideoURL ] = useState('');
    const [ fileError, setFileError ] = useState('');
    const fileInputRef = useRef(null);

    const navigate = useNavigate();

    useEffect(() => {
        if (!videoFile) {
            setVideoURL('');
            return;
        }
        const url = URL.createObjectURL(videoFile);
        setVideoURL(url);
        return () => URL.revokeObjectURL(url);
    }, [ videoFile ]);

    const pickFile = (file) => {
        const problem = videoFileProblem(file);
        if (problem) { setFileError(problem); return; }
        setFileError('');
        setVideoFile(file);
    };

    const onFileChange = (e) => {
        const file = e.target.files && e.target.files[ 0 ];
        if (!file) { setVideoFile(null); setFileError(''); return; }
        pickFile(file);
    };

    const onDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const file = e.dataTransfer?.files?.[ 0 ];
        if (file) pickFile(file);
    };

    const onDragOver = (e) => {
        e.preventDefault();
    };

    const openFileDialog = () => fileInputRef.current?.click();

    const onSubmit = async (e) => {
        e.preventDefault();

        const formData = new FormData();

        formData.append('name', name);
        formData.append('description', description);
        formData.append("video", videoFile);

        setSubmitting(true);
        setSubmitError('');
        try {
            await axios.post("/api/food", formData, {
                withCredentials: true,
            })
            navigate(`/food-partner/${account._id}`);
        } catch (err) {
            setSubmitError(getErrorMessage(err, 'Upload failed. Please try again.'));
        } finally {
            setSubmitting(false);
        }
    };

    const isDisabled = useMemo(() => !name.trim() || !videoFile || submitting, [ name, videoFile, submitting ]);

    if (authLoading) return <div className="page-shell"><TopBar /></div>;

    if (!isFoodPartner) {
        return (
            <SignInPrompt
                role="food-partner"
                title="Partner account required"
                message="Log in as a food partner to upload dish videos."
            />
        );
    }

    return (
        <div className="page-shell">
            <TopBar />
            <div className="create-food-page">
                <div className="create-food-card">
                    <header className="create-food-header">
                        <h1 className="create-food-title">Create Food</h1>
                        <p className="create-food-subtitle">Upload a short video, give it a name, and add a description.</p>
                    </header>

                    <form className="create-food-form" onSubmit={onSubmit}>
                        <div className="field-group">
                            <label htmlFor="foodVideo">Food Video</label>
                            <input
                                id="foodVideo"
                                ref={fileInputRef}
                                className="file-input-hidden"
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime"
                                onChange={onFileChange}
                            />

                            <div
                                className="file-dropzone"
                                role="button"
                                tabIndex={0}
                                onClick={openFileDialog}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFileDialog(); } }}
                                onDrop={onDrop}
                                onDragOver={onDragOver}
                            >
                                <div className="file-dropzone-inner">
                                    <svg className="file-icon" width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                        <path d="M10.8 3.2a1 1 0 0 1 .4-.08h1.6a1 1 0 0 1 1 1v1.6h1.6a1 1 0 0 1 1 1v1.6h1.6a1 1 0 0 1 1 1v7.2a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6.4a1 1 0 0 1 1-1h1.6V3.2a1 1 0 0 1 1-1h1.6a1 1 0 0 1 .6.2z" stroke="currentColor" strokeWidth="1.5" />
                                        <path d="M9 12.75v-1.5c0-.62.67-1 1.2-.68l4.24 2.45c.53.3.53 1.05 0 1.35L10.2 16.82c-.53.31-1.2-.06-1.2-.68v-1.5" fill="currentColor" />
                                    </svg>
                                    <div className="file-dropzone-text">
                                        <strong>Tap to upload</strong> or drag and drop
                                    </div>
                                    <div className="file-hint">MP4, WebM, MOV • Up to {MAX_VIDEO_MB} MB</div>
                                </div>
                            </div>

                            {fileError && <p className="error-text" role="alert">{fileError}</p>}

                            {videoFile && (
                                <div className="file-chip" aria-live="polite">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                                        <path d="M9 12.75v-1.5c0-.62.67-1 1.2-.68l4.24 2.45c.53.3.53 1.05 0 1.35L10.2 16.82c-.53.31-1.2-.06-1.2-.68v-1.5" />
                                    </svg>
                                    <span className="file-chip-name">{videoFile.name}</span>
                                    <span className="file-chip-size">{(videoFile.size / 1024 / 1024).toFixed(1)} MB</span>
                                    <div className="file-chip-actions">
                                        <button type="button" className="btn-ghost" onClick={openFileDialog}>Change</button>
                                        <button type="button" className="btn-ghost danger" onClick={() => { setVideoFile(null); setFileError(''); }}>Remove</button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {videoURL && (
                            <div className="video-preview">
                                <video className="video-preview-el" src={videoURL} controls playsInline preload="metadata" />
                            </div>
                        )}

                        <div className="field-group">
                            <label htmlFor="foodName">Name</label>
                            <input
                                id="foodName"
                                type="text"
                                placeholder="e.g., Spicy Paneer Wrap"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                            />
                        </div>

                        <div className="field-group">
                            <label htmlFor="foodDesc">Description</label>
                            <textarea
                                id="foodDesc"
                                rows={4}
                                placeholder="Write a short description: ingredients, taste, spice level, etc."
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                            />
                        </div>

                        {submitError && <p className="form-alert" role="alert">{submitError}</p>}

                        <div className="form-actions">
                            <button className="btn-ghost" type="button" onClick={() => navigate(-1)} disabled={submitting}>
                                Cancel
                            </button>
                            <button className="btn-primary" type="submit" disabled={isDisabled}>
                                {submitting ? 'Uploading…' : 'Save Food'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
            <BottomNav />
        </div>
    );
};

export default CreateFood;