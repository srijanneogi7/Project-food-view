import React from 'react'
import { BrowserRouter as Router, Link, Route, Routes } from 'react-router-dom';
import UserRegister from '../pages/auth/UserRegister';
import ChooseRegister from '../pages/auth/ChooseRegister';
import UserLogin from '../pages/auth/UserLogin';
import FoodPartnerRegister from '../pages/auth/FoodPartnerRegister';
import FoodPartnerLogin from '../pages/auth/FoodPartnerLogin';
import Home from '../pages/general/Home';
import Saved from '../pages/general/Saved';
import CreateFood from '../pages/food-partner/CreateFood';
import Profile from '../pages/food-partner/Profile';
import TopBar from '../components/TopBar';
import BottomNav from '../components/BottomNav';
import { AuthProvider } from '../context/AuthContext';

const NotFound = () => (
    <div className="page-shell">
        <TopBar />
        <section className="notice">
            <h2>Page not found</h2>
            <p>The page you&apos;re looking for doesn&apos;t exist.</p>
            <Link to="/" className="btn btn--primary">Go to home</Link>
        </section>
        <BottomNav />
    </div>
)

const AppRoutes = () => {
    return (
        <Router>
            <AuthProvider>
                <Routes>
                    <Route path="/register" element={<ChooseRegister />} />
                    <Route path="/user/register" element={<UserRegister />} />
                    <Route path="/user/login" element={<UserLogin />} />
                    <Route path="/food-partner/register" element={<FoodPartnerRegister />} />
                    <Route path="/food-partner/login" element={<FoodPartnerLogin />} />
                    <Route path="/" element={<Home />} />
                    <Route path="/saved" element={<Saved />} />
                    <Route path="/create-food" element={<CreateFood />} />
                    <Route path="/food-partner/:id" element={<Profile />} />
                    <Route path="*" element={<NotFound />} />
                </Routes>
            </AuthProvider>
        </Router>
    )
}

export default AppRoutes
