import React, { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { getErrorMessage } from '../context/AuthContext'

const NAME_MAX = 100
const DESCRIPTION_MAX = 1000

// Modal for a partner to rename a dish or change its description.
const EditDishDialog = ({ dish, onClose, onSaved }) => {
    const [ name, setName ] = useState(dish.name ?? '')
    const [ description, setDescription ] = useState(dish.description ?? '')
    const [ saving, setSaving ] = useState(false)
    const [ error, setError ] = useState('')
    const nameRef = useRef(null)

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKey)
        nameRef.current?.focus()
        return () => document.removeEventListener('keydown', onKey)
    }, [ onClose ])

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!name.trim()) { setError('Please enter a dish name.'); return }
        setSaving(true)
        setError('')
        try {
            const response = await axios.patch(`/api/food/${dish._id}`, { name, description }, { withCredentials: true })
            onSaved(response.data.food)
        } catch (err) {
            setError(getErrorMessage(err, 'Could not save your changes.'))
            setSaving(false)
        }
    }

    return (
        <div className="dialog-backdrop" onClick={onClose}>
            <form
                className="dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="edit-dish-title"
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSubmit}
            >
                <h2 id="edit-dish-title" className="dialog-title">Edit dish</h2>

                <label className="dialog-label" htmlFor="edit-dish-name">Name</label>
                <input
                    id="edit-dish-name"
                    ref={nameRef}
                    className="dialog-input"
                    value={name}
                    maxLength={NAME_MAX}
                    onChange={(e) => setName(e.target.value)}
                />

                <label className="dialog-label" htmlFor="edit-dish-description">Description</label>
                <textarea
                    id="edit-dish-description"
                    className="dialog-input"
                    rows={4}
                    value={description}
                    maxLength={DESCRIPTION_MAX}
                    onChange={(e) => setDescription(e.target.value)}
                />

                {error && <p className="form-alert" role="alert">{error}</p>}

                <div className="dialog-actions">
                    <button type="button" className="btn btn--ghost" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="submit" className="btn btn--primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
                </div>
            </form>
        </div>
    )
}

export default EditDishDialog
