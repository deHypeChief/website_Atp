/* eslint-disable react/prop-types */
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { useEffect, useRef } from "react";
import { isOutdated } from "../libs/freshness";
import Home from "./index";
import Navbar from "../components/navbar/navbar";
import Footer from "../components/footer/footer";
import Tournament from "./tornament";
import Coaching from "./coaching";
import Dashboard from "./user/dashboard"
import YourTicket from "./user/ticket"
import NotFound from "./notFound";
import CoachInfo from "./coachId";
import About from "./about";
import { Privacy, Terms } from "./legal";
import Resources from "./resources";
import ContactUs from "./contact";
import DashboardLayout from "./user/layout";
import { Login, SignUp, VerifyEmail } from "./signUser";
import { AdultMembership, ChildrenMembership, ComboMembership } from "./membership";
import Billing from "./user/billingValid";
import Tournaments from "./user/tournamentPage";
import Notifications from "./user/notificationPage";
import { Billings } from "./user/billingPage";
import YourCoach from "./user/coachPage";
import Tickets from "./user/ticketPage";
import { BillingHistory } from "./user/billingHistory";
import ForgotPassword from "./forgotPassword";
import ResetPassword from "./resetPassword";
import NewsArticle from "./newsArticle";
import Community from "./community";
import PlayerCommunity from "./user/community";
import LeaderboardPage from "./leaderboard";
import PlayerLeaderboard from "./user/leaderboardPage";
import VaultPage from "./vault";
import VaultAlbumPage from "./vaultAlbum";
import TutorialsPage from "./tutorials";
import TutorialPage from "./tutorial";
import FriendlyMatches from "./user/matchesPage";
import DrawPage from "./draw";
import CoachLayout from "./coach/layout";
import { CoachLogin, CoachSetup } from "./coach/login";
import { CoachApply, CoachApplyDone } from "./coach/apply";
import CoachOverview from "./coach/overview";
import { CoachPlayer, CoachPlayers } from "./coach/players";
import CoachSchedule from "./coach/schedule";
import CoachMessages from "./coach/messages";
import CoachReviews from "./coach/reviews";
import CoachFreeSessions from "./coach/freeSessions";
import CoachProfile from "./coach/profile";
import CoachTutorials from "./coach/tutorials";
import LiveScoreTicker from "../components/system/live-score-ticker";
import { ScrollToTop } from "../libs/hooks/use-scrollTop";
import "../libs/styles/routes-v2.css";
import "../libs/styles/pages-v3.css";
import "../libs/styles/mobile-polish.css";
import "../libs/styles/club.css";
import "../libs/styles/club-pages.css";
import "../libs/styles/portal-theme.css";
import "../libs/styles/portal.css";
import ClubChrome from "../components/system/club-chrome";
import { openShopWithSession, shopHref } from "../libs/shop";

// Hands the signed-in session to the shop when there is one, so a redirected player
// is not asked to sign in again on the storefront.
function ShopRedirect({ path = "/" }) { useEffect(() => { if (!openShopWithSession(path)) window.location.replace(shopHref(path)); }, [path]); return null; }
function ProductRedirect() { const { slug } = useParams(); return <ShopRedirect path={`/product/${slug}`} />; }

export default function App() {
    return (
        <>
            <BrowserRouter>
                <UpdateOnNavigate />
                <ClubMode />
                <ScrollToTop />
                <Navbar />
                <LiveScoreTicker mode="public" />
                <Routes>
                    <Route index element={<Home />} />
                    <Route path="/signup" element={<SignUp />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/verify-email" element={<VerifyEmail />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="/terms" element={<Terms />} />
                    <Route path="/tournaments" element={<Tournament />} />
                    <Route path="/resources" element={<Resources />} />
                    <Route path="/news" element={<Resources />} />
                    <Route path="/news/:slug" element={<NewsArticle />} />
                    <Route path="/shop" element={<ShopRedirect />} />
                    <Route path="/shop/:slug" element={<ProductRedirect />} />
                    <Route path="/community" element={<Community />} />
                    <Route path="/leaderboard" element={<LeaderboardPage />} />
                    <Route path="/draw/:tournamentId" element={<DrawPage />} />
                    <Route path="/vault" element={<VaultPage />} />
                    <Route path="/vault/tutorials" element={<TutorialsPage />} />
                    <Route path="/vault/tutorials/:id" element={<TutorialPage />} />
                    <Route path="/vault/:slug" element={<VaultAlbumPage />} />
                    <Route path="/gallery" element={<Navigate to="/vault" replace />} />
                    <Route path="/cart" element={<ShopRedirect path="/cart" />} />
                    <Route path="/store/payment/callback" element={<ShopRedirect path={`/payment/callback${window.location.search}`} />} />
                    <Route path="/membership/">
                        <Route path="/membership/children" element={<ChildrenMembership />} />
                        <Route path="/membership/adult" element={<AdultMembership />} />
                        <Route path="/membership/combo" element={<ComboMembership />} />
                    </Route>
                    <Route path="/coaching">
                        <Route index element={<Coaching />} />
                        <Route path="/coaching/:id" element={<CoachInfo />} />
                    </Route>
                    <Route path="/videos" element={<Navigate to="/vault/tutorials" replace />} />
                    <Route path="/contact" element={<ContactUs />} />
                    <Route path="/u" element={<DashboardLayout />}>
                        <Route index element={<Dashboard />} />
                        <Route path="/u/notifications" element={<Notifications />} />
                        <Route path="/u/tournaments" element={<Tournaments />} />
                        <Route path="/u/billings" element={<Billings />} />
                        <Route path="/u/coach" element={<YourCoach />} />
                        <Route path="/u/tickets" element={<Tickets />} />
                        <Route path="/u/matches" element={<FriendlyMatches />} />
                        {/* Order history now lives on the ATP ROYALE storefront. */}
                        <Route path="/u/orders" element={<ShopRedirect path="/orders" />} />
                        <Route path="/u/community" element={<PlayerCommunity />} />
                        <Route path="/u/leaderboard" element={<PlayerLeaderboard />} />
                        <Route path="/u/billings/history" element={<BillingHistory />} />
                        <Route path="/u/ticket/:tournamentID" element={<YourTicket />} />
                        <Route path="/u/bills/:type/:subType/:duration/:autoRenew" element={<Billing />} />
                    </Route>
                    {/* Coach portal: coaches sign in separately from players. */}
                    <Route path="/coach/login" element={<CoachLogin />} />
                    <Route path="/coach/setup" element={<CoachSetup />} />
                    <Route path="/coach/apply" element={<CoachApply />} />
                    <Route path="/coach/apply/done" element={<CoachApplyDone />} />
                    <Route path="/coach" element={<CoachLayout />}>
                        <Route index element={<CoachOverview />} />
                        <Route path="/coach/players" element={<CoachPlayers />} />
                        <Route path="/coach/players/:id" element={<CoachPlayer />} />
                        <Route path="/coach/schedule" element={<CoachSchedule />} />
                        <Route path="/coach/messages" element={<CoachMessages />} />
                        <Route path="/coach/free-sessions" element={<CoachFreeSessions />} />
                        <Route path="/coach/tutorials" element={<CoachTutorials />} />
                        <Route path="/coach/reviews" element={<CoachReviews />} />
                        <Route path="/coach/profile" element={<CoachProfile />} />
                    </Route>
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="*" element={<NotFound />} />
                </Routes>
                <Footer />
            </BrowserRouter>
        </>
    )
}

/** Pages a player or coach works in once signed in: the club look, without the public chrome. */
const isPortal = path => path === "/u" || path.startsWith("/u/") || path === "/coach" || path.startsWith("/coach/");

/**
 * Everywhere else is a club page: html.club switches on the ATP ROYALE look, and the
 * shop's motion and chrome come with it. The dashboard and coach portal keep neither.
 */
function ClubMode() {
    const { pathname } = useLocation();
    const portal = isPortal(pathname);
    useEffect(() => {
        document.documentElement.classList.add("club");
        document.documentElement.classList.toggle("portal", portal);
    }, [portal]);
    return portal ? null : <ClubChrome />;
}

/** A newer version of the site is live: the next move to another page loads it. */
function UpdateOnNavigate() {
    const { pathname } = useLocation();
    const last = useRef(pathname);
    useEffect(() => {
        if (pathname !== last.current && isOutdated()) window.location.reload();
        last.current = pathname;
    }, [pathname]);
    return null;
}
