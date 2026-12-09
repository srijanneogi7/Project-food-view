import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/AuthLayout';
import { getErrorMessage, passwordProblem, useAuth } from '../../context/AuthContext';

const UserRegister = () => {

    const navigate = useNavigate();
    const { refresh } = useAuth();
    const [ error, setError ] = useState('');
    const [ submitting, setSubmitting ] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        const firstName = e.target.firstName.value.trim();
        const lastName = e.target.lastName.value.trim();
        const email = e.target.email.value.trim();
        const password = e.target.password.value;

        if (!firstName || !email || !password) {
            setError('Please fill in your name, email, and password.');
            return;
        }
        const weakPassword = passwordProblem(password);
        if (weakPassword) {
            setError(weakPassword);
            return;
        }

        setSubmitting(true);
        setError('');
        try {
            await axios.post("/api/auth/user/register", {
                fullName: `${firstName} ${lastName}`.trim(),
                email,
                password
            },
            {
                withCredentials: true
            })
            await refresh();
            navigate("/")
        } catch (err) {
            setError(getErrorMessage(err, 'Registration failed. Please try again.'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <AuthLayout titleId="user-register-title" title="Create your account" subtitle="Join to explore and enjoy delicious meals.">
            <nav className="auth-alt-action" style={{ marginTop: '-4px' }}>
                <strong style={{ fontWeight: 600 }}>Switch:</strong> <Link to="/user/register">User</Link> • <Link to="/food-partner/register">Food partner</Link>
            </nav>
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
                {error && <p className="form-alert" role="alert">{error}</p>}
                <div className="two-col">
                    <div className="field-group">
                        <label htmlFor="firstName">First Name</label>
                        <input id="firstName" name="firstName" placeholder="Jane" autoComplete="given-name" />
                    </div>
                    <div className="field-group">
                        <label htmlFor="lastName">Last Name</label>
                        <input id="lastName" name="lastName" placeholder="Doe" autoComplete="family-name" />
                    </div>
                </div>
                <div className="field-group">
                    <label htmlFor="email">Email</label>
                    <input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" />
                </div>
                <div className="field-group">
                    <label htmlFor="password">Password</label>
                    <input id="password" name="password" type="password" placeholder="••••••••" autoComplete="new-password" minLength={8} />
                    <p className="small-note">At least 8 characters, with a letter and a number.</p>
                </div>
                <button className="auth-submit" type="submit" disabled={submitting}>
                    {submitting ? 'Creating account…' : 'Sign Up'}
                </button>
            </form>
            <div className="auth-alt-action">
                Already have an account? <Link to="/user/login">Sign in</Link>
            </div>
        </AuthLayout>
    );
};

export default UserRegister;
