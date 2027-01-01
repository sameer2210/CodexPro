import { lazy, Suspense } from "react";
import {
  BrowserRouter as AppRouter,
  Routes as AppRoutes,
  Navigate,
  Outlet,
  Route,
  useLocation,
} from "react-router-dom";
import Layout from "../components/layout/Layout";
import AuthLayout from "../components/auth/AuthLayout";
import {
  getValidAcademyToken,
  getValidTeamToken,
  resolveIsAdmin,
} from "../api/authTokens";
import { useAuth } from "../context/AuthContext";
import { useAppSelector } from "../store/hooks";

// Lazy load components for performance
const Login = lazy(() => import("../views/Auth/Login"));
const Register = lazy(() => import("../views/Auth/Register"));
const AcceptInvite = lazy(() => import("../views/Auth/AcceptInvite"));
const ForgotPassword = lazy(() => import("../components/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("../components/auth/ResetPassword"));

const Landing = lazy(() => import("../views/Landing"));
const MainDashboard = lazy(() => import("../views/MainDashboard"));
const StudyDashboard = lazy(() => import("../views/Study/StudyDashboard"));
const DSAPracticePage = lazy(() => import("../views/Study/DSAPracticePage"));
const StudyCodingWorkspace = lazy(() => import("../views/Study/StudyCodingWorkspace"));
const PrepHubPage = lazy(() => import("../views/Study/PrepHubPage"));
const StudyVisualizerPage = lazy(() => import("../views/Study/StudyVisualizerPage"));
const SystemDesignHub = lazy(() => import("../views/Study/SystemDesignHub"));
const PlanlyPage = lazy(() => import("../views/Study/PlanlyPage"));
const ArenaDashboard = lazy(() => import("../views/Arena/ArenaDashboard"));
const DashboardPage = lazy(
  () => import("../components/dashboards/DashboardPage"),
);
const Premium = lazy(() => import("../components/common/Premium"));
const DoubtAi = lazy(() => import("../components/Ai/DoubtAi"));
const CreateProject = lazy(() => import("../components/project/CreateProject"));
const Project = lazy(() => import("../components/project/Project"));
const CollabLobby = lazy(() => import("../views/Collab/CollabLobby"));
const CollabRoom = lazy(() => import("../views/Collab/CollabRouteEntry"));
const CollabInviteAccept = lazy(() => import("../views/Collab/CollabInviteAccept"));
const ChatPage = lazy(() => import("../views/Chat/ChatPage"));

// Platform Academy & Problem Solving
const Problem = lazy(() => import("../components/academy/Problem"));
const ProblemSolve = lazy(() => import("../components/academy/ProblemSolve"));
const PlaylistDetail = lazy(
  () => import("../components/academy/PlaylistDetail"),
);
const DSAVisualizer = lazy(() => import("../components/academy/DSAVisualizer"));
const Explore = lazy(() => import("../components/academy/Explore"));
const Interview = lazy(() => import("../components/academy/Interview"));

// Contest Arena
const ContestWorkspace = lazy(
  () => import("../components/contest/ContestWorkspace"),
);
const ContestLeaderboard = lazy(
  () => import("../components/contest/ContestLeaderboard"),
);

// Community & Communications
const DiscussPage = lazy(() => import("../components/connections/DiscussPage"));
const DiscussionDetail = lazy(
  () => import("../components/connections/DiscussionDetail"),
);
const Meeting = lazy(() => import("../components/connections/Meeting"));
const ActiveMemberPage = lazy(
  () => import("../components/user/ActiveMemberPage"),
);

// User & Platform Core
const UserProfile = lazy(() => import("../components/user/UserProfile"));
const Homepage = lazy(() => import("../views/Homepage"));
const Settings = lazy(() => import("../components/page/Settings"));
const Help = lazy(() => import("../components/page/Help"));
const Notification = lazy(() => import("../components/page/Notification"));
const NotFound = lazy(() => import("../components/ui/NotFound"));

// Admin Management
const AdminPage = lazy(() => import("../views/Admin/AdminPage"));
const CreateProblem = lazy(() => import("../components/admin/CreateProblem"));
const UpdateProblem = lazy(() => import("../components/admin/UpdateProblem"));
const DeleteProblem = lazy(() => import("../components/admin/DeleteProblem"));
const ManageVideo = lazy(() => import("../components/admin/ManageVideo"));
const UploadVideo = lazy(() => import("../components/admin/UploadVideo"));
const UserManagement = lazy(() => import("../components/admin/UserManagement"));
const UserAnalytics = lazy(() => import("../components/admin/UserAnalytics"));
const PlatformAnalytics = lazy(
  () => import("../components/admin/PlatformAnalytics"),
);
const AdminContest = lazy(
  () => import("../components/admin/contest/AdminContest"),
);
const CreateContestForm = lazy(
  () => import("../components/admin/contest/CreateContestForm"),
);
const AdminContestDetail = lazy(
  () => import("../components/admin/contest/ContestDetail"),
);

// Loading fallback component
const LoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-[var(--cx-bg-shell)] font-sans">
    <div className="flex flex-col items-center gap-4">
      <div className="w-10 h-10 border-2 border-[var(--cx-border-subtle)] border-t-[var(--cx-text-primary)] rounded-full animate-spin" />
      <p className="text-sm font-medium text-[var(--cx-text-muted)]">
        Loading CodeX...
      </p>
    </div>
  </div>
);

const hasActiveAuthSession = (reduxIsAuth) => {
  const validTeamToken = getValidTeamToken();
  const validAcademyToken = getValidAcademyToken();
  const validReduxAuth = reduxIsAuth && !!validTeamToken;
  return validReduxAuth || !!validTeamToken || !!validAcademyToken;
};

// Team / IDE protected routes — team JWT or Academy JWT (domain APIs remain isolated)
const PrivateRoute = () => {
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const isAuthenticated = hasActiveAuthSession(reduxIsAuth);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
};

// Admin-only routes — requires active session AND admin role/isAdmin
const AdminRoute = () => {
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const teamUser = useAppSelector((state) => state.auth.user);
  const { user: academyUser, isAuthenticated: academyAuthenticated } = useAuth();
  const { pathname } = useLocation();

  if (!hasActiveAuthSession(reduxIsAuth)) {
    return <Navigate to="/login" replace />;
  }

  const isAdmin = resolveIsAdmin({
    pathname,
    teamUser,
    teamAuthenticated: reduxIsAuth,
    academyUser,
    academyAuthenticated,
  });

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

// Public auth & landing pages — redirect authenticated users to /dashboard
const PublicRoute = () => {
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const { pathname } = useLocation();

  const authOnlyPublicPaths = [
    "/",
    "/login",
    "/register",
    "/academy/login",
    "/academy/register",
  ];
  if (authOnlyPublicPaths.includes(pathname) && hasActiveAuthSession(reduxIsAuth)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
};

const UnknownRouteFallback = () => {
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const isAuthenticated = hasActiveAuthSession(reduxIsAuth);
  return <Navigate to={isAuthenticated ? "/dashboard" : "/"} replace />;
};

const Routes = () => {
  return (
    <AppRouter>
      <Suspense fallback={<LoadingFallback />}>
        <AppRoutes>
          {/* Public Routes */}
          <Route element={<PublicRoute />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Landing />} />
            </Route>
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>
            <Route path="/invite/:token" element={<AcceptInvite />} />
            <Route
              path="/academy/login"
              element={<Navigate to="/login" replace />}
            />
            <Route
              path="/academy/register"
              element={<Navigate to="/register" replace />}
            />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
          </Route>

          {/* Protected Routes */}
          <Route element={<PrivateRoute />}>
            {/* Main Hub & Practice Workspace */}
            <Route path="/dashboard" element={<MainDashboard />} />
            <Route path="/practice" element={<Navigate to="/dashboard" replace />} />
            <Route path="/projects" element={<Navigate to="/dashboard" replace />} />
            <Route path="/create-project" element={<CreateProject />} />
            <Route path="/project/:id" element={<Project />} />

            {/* Collab Rooms */}
            <Route path="/collab" element={<CollabLobby />} />
            <Route path="/collab/create" element={<CollabLobby />} />
            <Route path="/collab/invite/:token" element={<CollabInviteAccept />} />
            <Route path="/collab/:roomId" element={<CollabRoom />} />

            {/* Study Area (Learning Workspace + DSA) */}
            <Route path="/study" element={<StudyDashboard />} />
            <Route path="/study/dsa" element={<DSAPracticePage />} />
            <Route path="/study/dsa/:problemId" element={<StudyCodingWorkspace />} />
            <Route path="/study/prep-hub" element={<PrepHubPage />} />
            <Route path="/study/visualizer" element={<StudyVisualizerPage />} />
            <Route path="/study/system-design" element={<SystemDesignHub />} />
            <Route path="/study/planly" element={<PlanlyPage />} />
            <Route path="/stats" element={<DashboardPage />} />
            <Route path="/premium" element={<Premium />} />

            {/* Platform Academy & Problem Solving */}
            <Route path="/dsa-progress" element={<Problem />} />
            <Route
              path="/problems"
              element={<Navigate to="/dsa-progress" replace />}
            />
            <Route path="/problem/:problemId" element={<ProblemSolve />} />
            <Route path="/problems/:problemId" element={<ProblemSolve />} />
            <Route path="/playlists/:id" element={<PlaylistDetail />} />
            <Route path="/playlist/:id" element={<PlaylistDetail />} />
            <Route path="/visualizer" element={<DSAVisualizer />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/interview" element={<Interview />} />
            <Route path="/doubt-ai" element={<DoubtAi />} />

            {/* Arena & Contest Workspace */}
            <Route path="/arena" element={<ArenaDashboard />} />
            <Route
              path="/arena/dsa"
              element={<DSAPracticePage layoutMode="arena" />}
            />
            <Route
              path="/arena/problems"
              element={<Problem layoutMode="arena" />}
            />
            <Route
              path="/arena/discuss"
              element={<DiscussPage layoutMode="arena" />}
            />
            <Route path="/contests" element={<ArenaDashboard />} />
            <Route path="/contest/:contestId" element={<ContestWorkspace />} />
            <Route
              path="/contest/:contestId/leaderboard"
              element={<ContestLeaderboard />}
            />
            <Route
              path="/contest/:contestId/problem/:problemId"
              element={<ContestWorkspace />}
            />

            {/* Community & Communications */}
            <Route path="/chat" element={<ChatPage />} />
            <Route path="/discuss" element={<DiscussPage />} />
            <Route
              path="/discussion/:discussionId"
              element={<DiscussionDetail />}
            />
            <Route path="/meeting" element={<Meeting />} />
            <Route path="/meeting/:projectId" element={<Meeting />} />
            <Route path="/active-members" element={<ActiveMemberPage />} />

            {/* User & Platform Core */}
            <Route path="/profile" element={<UserProfile />} />
            <Route path="/homepage" element={<Homepage />} />
            <Route path="/team" element={<MainDashboard />} />
            <Route path="/activity" element={<MainDashboard />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/help" element={<Help />} />
            <Route path="/notifications" element={<Notification />} />

            {/* Admin Management */}
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/admin/create" element={<CreateProblem />} />
              <Route path="/admin/update" element={<UpdateProblem />} />
              <Route path="/admin/delete" element={<DeleteProblem />} />
              <Route path="/admin/video" element={<ManageVideo />} />
              <Route path="/admin/upload/:problemId" element={<UploadVideo />} />
              <Route
                path="/admin/upload-video/:problemId"
                element={<UploadVideo />}
              />
              <Route path="/admin/users" element={<UserManagement />} />
              <Route path="/admin/analytics" element={<PlatformAnalytics />} />
              <Route path="/admin/user-analytics" element={<UserAnalytics />} />
              <Route path="/admin/contest" element={<AdminContest />} />
              <Route
                path="/admin/contest/create"
                element={<CreateContestForm />}
              />
              <Route path="/admin/contest/:id" element={<AdminContestDetail />} />
            </Route>
          </Route>

          {/* 404 & Fallback */}
          <Route path="/not-found" element={<NotFound />} />
          <Route path="*" element={<UnknownRouteFallback />} />
        </AppRoutes>
      </Suspense>
    </AppRouter>
  );
};

export default Routes;
