import React, { Suspense, lazy, useEffect, useRef } from "react";
import Home from "@/components/feed/Home";
import MainLayout from "@/components/layout/MainLayout";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { io } from "socket.io-client";
import { useDispatch, useSelector } from "react-redux";
import { setSocketConnected, setSocketInstance } from "./redux/socketSlice";
import { setAuthUser, updateUserLastSeen, updateUserPrivacy } from "./redux/authSlice";
import { appendMessage, setOnlineUsers, deleteMessageForEveryone, deleteMessageForMe, clearAllMessages } from "./redux/chatSlice";
import {
  removeNotification,
  setLikeNotification,
  setNotifications,
  removeNotificationByMatch,
} from "./redux/rtnSlice";
import axios from "axios";
import { appendPost, removePost, setSelectedPost, updatePost } from "./redux/postSlice";
import ProtectedRoutes from "@/components/common/ProtectedRoutes";
import { API_BASE_URL, apiUrl } from "./lib/api";
import { playMessageSound, playReactionSound } from "./lib/sound";
import { showBackgroundTabNotification } from "./lib/pushNotifications";
import { refreshActivityBadges, resetActivityBadges } from "./lib/activityBadges";
import NetworkStatusBanner from "@/components/common/NetworkStatusBanner";
import PwaManager from "@/components/common/PwaManager";
import { toast } from "sonner";

// Code-split route components for optimized bundle size & fast initial paint
import ProfileSkeleton from "@/components/profile/ProfileSkeleton";
const loadChatPage = () => import("@/components/chat/ChatPage");
const loadProfile = () => import("@/components/profile/Profile");
const loadPulsePage = () => import("@/components/pulse/PulsePage");
const loadNotificationsPage = () => import("@/components/notifications/NotificationsPage");
const ChatPage = lazy(loadChatPage);
const Profile = lazy(loadProfile);
const EditProfile = lazy(() => import("@/components/profile/EditProfile"));
const AccountSecurity = lazy(() => import("@/components/profile/AccountSecurity"));
const SearchPage = lazy(() => import("@/components/search/SearchPage"));
const Login = lazy(() => import("@/components/auth/Login"));
const Signup = lazy(() => import("@/components/auth/Signup"));
const ForgotPassword = lazy(() => import("@/components/auth/ForgotPassword"));
const NotFound = lazy(() => import("@/components/common/NotFound"));
const ProfileSetup = lazy(() => import("@/components/onboarding/ProfileSetup"));
const WelcomeScreen = lazy(() => import("@/components/onboarding/WelcomeScreen"));
const PostDetailPage = lazy(() => import("@/components/feed/PostDetailPage"));
const HashtagExplorePage = lazy(() => import("@/components/feed/HashtagExplorePage"));
const ReelsPage = lazy(() => import("@/components/feed/ReelsPage"));
const PulsePage = lazy(loadPulsePage);
const CapsulesPage = lazy(() => import("@/components/capsules/CapsulesPage"));
const AskPage = lazy(() => import("@/components/ask/AskPage"));
const NotificationsPage = lazy(loadNotificationsPage);
const SettingsPage = lazy(() => import("@/components/settings/SettingsPage"));

const RouteSuspense = ({ children, fallback }) => (
  <Suspense
    fallback={
      fallback || (
        <div className="w-full max-w-xl mx-auto p-4 space-y-4 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-full bg-[var(--surface-2)]" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-32 rounded-md bg-[var(--surface-2)]" />
              <div className="h-3 w-20 rounded-md bg-[var(--surface-2)]/70" />
            </div>
          </div>
          <div className="h-48 w-full rounded-2xl bg-[var(--surface-2)]" />
        </div>
      )
    }
  >
    {children}
  </Suspense>
);

const browserRouter = createBrowserRouter([
  {
    path: "/",
    element: (
      <ProtectedRoutes>
        <MainLayout />
      </ProtectedRoutes>
    ),
    children: [
      {
        path: "/",
        element: (
          <ProtectedRoutes>
            <Home />
          </ProtectedRoutes>
        ),
      },
      {
        path: "/profile/:id",
        element: (
          <ProtectedRoutes>
            <RouteSuspense fallback={<ProfileSkeleton />}>
              <Profile />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/account/edit",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <EditProfile />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/account/security",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <AccountSecurity />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/chat",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <ChatPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/explore",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <SearchPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/search",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <SearchPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/reels",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <ReelsPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/pulse",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <PulsePage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/capsules",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <CapsulesPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/ask",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <AskPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/pulse/:id",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <PulsePage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/explore/tags/:tag",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <HashtagExplorePage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/notifications",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <NotificationsPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/settings",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <SettingsPage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
      {
        path: "/tag/:tag",
        element: (
          <ProtectedRoutes>
            <RouteSuspense>
              <HashtagExplorePage />
            </RouteSuspense>
          </ProtectedRoutes>
        ),
      },
    ],
  },
  {
    path: "/post/:id",
    element: (
      <RouteSuspense>
        <PostDetailPage />
      </RouteSuspense>
    ),
  },
  {
    path: "/login",
    element: (
      <RouteSuspense>
        <Login />
      </RouteSuspense>
    ),
  },
  {
    path: "/signup",
    element: (
      <RouteSuspense>
        <Signup />
      </RouteSuspense>
    ),
  },
  {
    path: "/forgot-password",
    element: (
      <RouteSuspense>
        <ForgotPassword />
      </RouteSuspense>
    ),
  },
  {
    path: "/welcome/setup",
    element: (
      <ProtectedRoutes>
        <RouteSuspense>
          <ProfileSetup />
        </RouteSuspense>
      </ProtectedRoutes>
    ),
  },
  {
    path: "/welcome",
    element: (
      <ProtectedRoutes>
        <RouteSuspense>
          <WelcomeScreen />
        </RouteSuspense>
      </ProtectedRoutes>
    ),
  },
  /* ---------- CATCH-ALL 404 ---------- */
  {
    path: "*",
    element: (
      <RouteSuspense>
        <NotFound />
      </RouteSuspense>
    ),
  },
]);

function App() {
  const { user, selectedUser } = useSelector((store) => store.auth);
  const dispatch = useDispatch();
  const selectedUserRef = useRef(selectedUser);
  const currentUserRef = useRef(user);
  const currentUserId = user?._id;
  const hasUser = Boolean(user);

  // Prefetch the most-used route chunks after the app becomes idle.
  // This removes route-loading delay without blocking the initial feed render.
  useEffect(() => {
    if (!currentUserId) return undefined;
    if (typeof navigator !== "undefined" && navigator.connection?.saveData) {
      return undefined;
    }

    const loaders = [loadChatPage, loadProfile, loadPulsePage, loadNotificationsPage];
    let cancelled = false;
    let idleId = null;
    let timeoutId = null;

    const prefetch = () => {
      if (cancelled) return;
      loaders.forEach((load) => load().catch(() => {}));
    };

    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(prefetch, { timeout: 2500 });
    } else {
      timeoutId = window.setTimeout(prefetch, 1200);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [currentUserId]);

  // Silent background session synchronization
  useEffect(() => {
    if (!currentUserId) {
      if (hasUser) dispatch(setAuthUser(null));
      return undefined;
    }

    const checkSession = () => {
      // If client is known to be offline, skip request until network is restored
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return;
      }

      axios
        .get(apiUrl("/api/v1/user/me"), { withCredentials: true })
        .then((response) => {
          if (!response.data?.user?._id) {
            dispatch(setAuthUser(null));
            return;
          }
          dispatch(setAuthUser(response.data.user));
        })
        .catch((error) => {
          // Only invalidate session if backend explicitly rejected with 401/404
          if (error.response?.status === 401 || error.response?.status === 404) {
            dispatch(setAuthUser(null));
          }
          // Network errors or offline failures keep cached session active
        });
    };

    checkSession();

    // Re-validate session whenever the browser regains internet connectivity
    window.addEventListener("online", checkSession);
    return () => {
      window.removeEventListener("online", checkSession);
    };
  }, [currentUserId, dispatch, hasUser]);

  // Proactive background silent refresh every 15 minutes + guaranteed auto-logout listener
  useEffect(() => {
    if (!currentUserId) return undefined;

    const refreshInterval = setInterval(() => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      axios
        .post(apiUrl("/api/v1/user/refresh-token"), {}, { withCredentials: true })
        .then((res) => {
          if (res.data?.user) dispatch(setAuthUser(res.data.user));
        })
        .catch(() => {});
    }, 15 * 60 * 1000);

    const handleSessionExpired = () => {
      dispatch(setAuthUser(null));
      dispatch(setSelectedPost(null));
      toast.error("Session expired. Please log in again.", {
        id: "nova-session-expired",
      });
    };

    window.addEventListener("nova:session-expired", handleSessionExpired);

    return () => {
      clearInterval(refreshInterval);
      window.removeEventListener("nova:session-expired", handleSessionExpired);
    };
  }, [currentUserId, dispatch]);

  /* ---------- SOCKET + NOTIFICATIONS ---------- */
  useEffect(() => {
    selectedUserRef.current = selectedUser;
  }, [selectedUser]);

  useEffect(() => {
    currentUserRef.current = user;
  }, [user]);

  useEffect(() => {
    dispatch(setSelectedPost(null));
  }, [dispatch]);

  useEffect(() => {
    if (user?._id) {
      const socketio = io(API_BASE_URL, {
        query: {
          userId: user?._id,
        },
        transports: ["polling", "websocket"],
        withCredentials: true,
      });
      setSocketInstance(socketio);

      if (typeof navigator === "undefined" || navigator.onLine) {
        axios
          .get(apiUrl("/api/v1/user/notifications"), { withCredentials: true })
          .then((response) => {
            if (response.data.success) {
              dispatch(
                setNotifications({ notifications: response.data.notifications }),
              );
            }
          })
          .catch(() => undefined);
      }

      socketio.on("connect", () => {
        dispatch(setSocketConnected(true));
      });

      socketio.on("disconnect", () => {
        dispatch(setSocketConnected(false));
      });

      socketio.on("getOnlineUsers", (onlineUsers) => {
        dispatch(setOnlineUsers(onlineUsers));
      });

      socketio.on("userLastSeen", (data) => {
        if (data?.userId) {
          dispatch(updateUserLastSeen(data));
        }
      });

      socketio.on("newMessage", (payload) => {
        const message = payload?.newMessage || payload;
        const convId = (payload?.conversationId || message?.conversationId)?.toString();
        const activeUserId = selectedUserRef.current?._id;
        const activeId = activeUserId?.toString();
        const sId = (typeof message?.senderId === "object" ? message?.senderId?._id : message?.senderId)?.toString();
        const rId = (typeof message?.receiverId === "object" ? message?.receiverId?._id : message?.receiverId)?.toString();
        const myId = user?._id?.toString();

        const belongsToActiveChat =
          Boolean(activeId) &&
          (sId === activeId || rId === activeId || (Boolean(convId) && convId === activeId));

        if (belongsToActiveChat) {
          dispatch(appendMessage(message));
          if (
            window.location.pathname === "/chat" &&
            sId !== myId
          ) {
            axios
              .patch(
                apiUrl(`/api/v1/message/read/${activeId}`),
                {},
                { withCredentials: true },
              )
              .catch(() => {});
          }
        }
        if (sId !== myId) {
          const isAllMessagesMuted = localStorage.getItem("nova_notif_messages") === "false";
          let isChatMuted = false;
          try {
            const list = JSON.parse(localStorage.getItem("nova_muted_chats") || "[]");
            isChatMuted = (sId && list.includes(sId)) || (convId && list.includes(convId));
          } catch {
            // Ignore parse errors from localStorage
          }
          if (!isAllMessagesMuted && !isChatMuted) {
            playMessageSound();
          }
        }
      });

      socketio.on("conversationCleared", ({ otherUserId }) => {
        if (
          otherUserId?.toString() === selectedUserRef.current?._id?.toString() ||
          otherUserId?.toString() === user?._id?.toString()
        ) {
          dispatch(clearAllMessages());
        }
      });

      socketio.on("messageDeletedForEveryone", ({ messageId, deletedAt }) => {
        if (messageId) {
          dispatch(deleteMessageForEveryone({ messageId, deletedAt }));
        }
      });

      socketio.on("messageDeletedForMe", ({ messageId }) => {
        if (messageId) {
          dispatch(deleteMessageForMe({ messageId }));
        }
      });

      socketio.on("notification", (notification) => {
        if (notification.type === "message") {
          const isAllMessagesMuted = localStorage.getItem("nova_notif_messages") === "false";
          if (isAllMessagesMuted) return;
        }

        let isChatMuted = false;
        try {
          const list = JSON.parse(localStorage.getItem("nova_muted_chats") || "[]");
          isChatMuted = list.includes(notification.userId);
        } catch {
          // Ignore parse errors from localStorage
        }
        if (isChatMuted) return;

        const isOpenConversationMessage =
          notification.type === "message" &&
          window.location.pathname === "/chat" &&
          selectedUserRef.current?._id === notification.userId;

        if (isOpenConversationMessage) {
          dispatch(
            removeNotification(notification.notificationId || notification._id),
          );
          axios
            .patch(
              apiUrl(`/api/v1/message/read/${notification.userId}`),
              {},
              { withCredentials: true },
            )
            .catch((error) => {
              console.error(
                "Unable to clear an active-chat notification:",
                error,
              );
            });
          return;
        }
        dispatch(setLikeNotification(notification));
        if (notification.type === "capsule_unlocked" || notification.type === "ask_received") {
          refreshActivityBadges(true);
        }
        // Deliver OS-level notification banner when Nova is in another tab / minimized
        // (same tag deduplicates cleanly with Web Push so there's never a double banner)
        showBackgroundTabNotification(notification);
      });

      socketio.on("notificationRemoved", (removed) => {
        if (removed) dispatch(removeNotificationByMatch(removed));
      });

      socketio.on("newPost", (newPost) => {
        if (!newPost?._id) return;
        const me = currentUserRef.current;
        const authorId = (newPost.author?._id || newPost.author)?.toString();
        const myId = me?._id?.toString();
        const isSelf = Boolean(authorId && myId && authorId === myId);
        const isFollowing = Boolean(
          authorId &&
            (me?.following || []).some(
              (id) => (id?._id || id)?.toString() === authorId,
            ),
        );
        if (isSelf || isFollowing) {
          dispatch(appendPost(newPost));
        }
      });

      socketio.on("postUpdated", (post) => {
        if (post?._id) dispatch(updatePost(post));
      });

      socketio.on("messageReactionUpdated", (update) => {
        const isCurrentChatOpen =
          window.location.pathname === "/chat" &&
          (selectedUserRef.current?._id === update?.conversationId ||
            selectedUserRef.current?._id === update?.senderId ||
            selectedUserRef.current?._id === update?.receiverId);

        if (
          !isCurrentChatOpen &&
          update?.actorId &&
          update.actorId !== user?._id &&
          update?.emoji
        ) {
          playReactionSound();
        }
      });

      socketio.on("postDeleted", (postId) => {
        if (postId) dispatch(removePost(postId));
      });

      socketio.on("accountDeleted", ({ postIds = [] } = {}) => {
        postIds.forEach((postId) => dispatch(removePost(postId)));
      });

      socketio.on("userPrivacyChanged", ({ userId, whoCanMessage }) => {
        dispatch(updateUserPrivacy({ userId, whoCanMessage }));
      });

      return () => {
        socketio.close();
        setSocketInstance(null);
        dispatch(setSocketConnected(false));
      };
    }
  }, [user, dispatch]);

  // Keep Capsules & Ask live sidebar badges synced on login & tab focus
  useEffect(() => {
    if (!user?._id) {
      resetActivityBadges();
      return undefined;
    }
    refreshActivityBadges(true);
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshActivityBadges(false);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [user?._id]);

  return (
    <div className="min-h-dvh">
      <NetworkStatusBanner />
      <PwaManager />
      <RouterProvider router={browserRouter} />
    </div>
  );
}

export default App;
