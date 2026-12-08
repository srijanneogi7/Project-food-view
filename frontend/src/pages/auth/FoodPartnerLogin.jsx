import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/AuthLayout';
import { getErrorMessage, useAuth } from '../../context/AuthContext';

const FoodPartnerLogin = () => {

  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [ error, setError ] = useState('');
  const [ submitting, setSubmitting ] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const email = e.target.email.value.trim();
    const password = e.target.password.value;

    if (!email || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await axios.post("/api/auth/food-partner/login", {
        email,
        password
      }, { withCredentials: true });
      await refresh();
      navigate("/create-food");
    } catch (err) {
      setError(getErrorMessage(err, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout titleId="partner-login-title" title="Partner login" subtitle="Access your store and upload dish videos.">
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <div className="field-group">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" placeholder="business@example.com" autoComplete="email" />
        </div>
        <div className="field-group">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" placeholder="Password" autoComplete="current-password" />
        </div>
        <button className="auth-submit" type="submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
      <div className="auth-alt-action">
        New partner? <Link to="/food-partner/register">Create an account</Link>
      </div>
      <div className="auth-alt-action">
        Not a business? <Link to="/user/login">Customer login</Link>
      </div>
    </AuthLayout>
  );
};

export default FoodPartnerLogin;
