import React from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../../components/AuthLayout';

const ChooseRegister = () => {
  return (
    <AuthLayout titleId="choose-register-title" title="Register" subtitle="Pick how you want to join the platform.">
      <div style={{display:'flex', flexDirection:'column', gap:'16px'}}>
        <Link to="/user/register" className="btn btn--primary btn--lg btn--block">
          Register as normal user
        </Link>
        <Link to="/food-partner/register" className="btn btn--ghost btn--lg btn--block">
          Register as food partner
        </Link>
      </div>
      <div className="auth-alt-action" style={{marginTop:'4px'}}>
        Already have an account? <Link to="/user/login">Sign in</Link> · <Link to="/food-partner/login">Partner login</Link>
      </div>
    </AuthLayout>
  );
};

export default ChooseRegister;
