import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/AuthLayout';
import { getErrorMessage, passwordProblem, useAuth } from '../../context/AuthContext';

const FoodPartnerRegister = () => {

  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [ error, setError ] = useState('');
  const [ submitting, setSubmitting ] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const businessName = e.target.businessName.value.trim();
    const contactName = e.target.contactName.value.trim();
    const phone = e.target.phone.value.trim();
    const email = e.target.email.value.trim();
    const password = e.target.password.value;
    const address = e.target.address.value.trim();

    if (!businessName || !contactName || !phone || !email || !password || !address) {
      setError('Please fill in every field.');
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
      await axios.post("/api/auth/food-partner/register", {
        name: businessName,
        contactName,
        phone,
        email,
        password,
        address
      }, { withCredentials: true });
      await refresh();
      navigate("/create-food");
    } catch (err) {
      setError(getErrorMessage(err, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout titleId="partner-register-title" title="Partner sign up" subtitle="Grow your business with our platform.">
      <nav className="auth-alt-action" style={{marginTop: '-4px'}}>
        <strong style={{fontWeight:600}}>Switch:</strong> <Link to="/user/register">User</Link> • <Link to="/food-partner/register">Food partner</Link>
      </nav>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <div className="field-group">
          <label htmlFor="businessName">Business Name</label>
          <input id="businessName" name="businessName" placeholder="Tasty Bites" autoComplete="organization" />
        </div>
        <div className="two-col">
          <div className="field-group">
            <label htmlFor="contactName">Contact Name</label>
            <input id="contactName" name="contactName" placeholder="Jane Doe" autoComplete="name" />
          </div>
          <div className="field-group">
            <label htmlFor="phone">Phone</label>
            <input id="phone" name="phone" type="tel" placeholder="+91 98765 43210" autoComplete="tel" />
          </div>
        </div>
        <div className="field-group">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" placeholder="business@example.com" autoComplete="email" />
        </div>
        <div className="field-group">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" placeholder="Create password" autoComplete="new-password" minLength={8} />
          <p className="small-note">At least 8 characters, with a letter and a number.</p>
        </div>
        <div className="field-group">
          <label htmlFor="address">Address</label>
          <input id="address" name="address" placeholder="123 Market Street" autoComplete="street-address" />
          <p className="small-note">Full address helps customers find you faster.</p>
        </div>
        <button className="auth-submit" type="submit" disabled={submitting}>
          {submitting ? 'Creating account…' : 'Create Partner Account'}
        </button>
      </form>
      <div className="auth-alt-action">
        Already a partner? <Link to="/food-partner/login">Sign in</Link>
      </div>
    </AuthLayout>
  );
};

export default FoodPartnerRegister;
