//authSlice.js
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { REHYDRATE } from "redux-persist";
import api, { clearTeamSession } from "../../api/config";
import {
  getValidTeamToken,
  setActiveAuthContext,
} from "../../api/authTokens";
import { disconnectSharedSocket } from "../../services/socket/socketClient";

// Async thunks
export const loginUser = createAsyncThunk(
  "auth/login",
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await api.post("/auth/login", credentials);
      if (!response.data?.success) {
        return rejectWithValue(response.data?.message || "Login failed");
      }

      localStorage.setItem("codex_token", response.data.token);
      localStorage.setItem("codex_team", response.data.user.teamName);
      localStorage.setItem("codex_username", response.data.user.username);
      setActiveAuthContext("team");
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || "Login failed");
    }
  },
);

export const registerUser = createAsyncThunk(
  "auth/register",
  async (userData, { rejectWithValue }) => {
    try {
      const response = await api.post("/auth/register", userData);
      if (!response.data?.success) {
        return rejectWithValue(response.data?.message || "Registration failed");
      }
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Registration failed",
      );
    }
  },
);

const getInitialAuthState = () => {
  const token = localStorage.getItem("codex_token");
  if (!token)
    return {
      user: { username: null, teamName: null, isAdmin: false },
      token: null,
      isAuthenticated: false,
    };

  try {
    const tokenData = JSON.parse(atob(token.split(".")[1]));
    if (tokenData.exp < Date.now() / 1000) {
      clearTeamSession();
      return {
        user: { username: null, teamName: null, isAdmin: false },
        token: null,
        isAuthenticated: false,
      };
    }
    return {
      user: {
        username: localStorage.getItem("codex_username") || tokenData.username || null,
        teamName: localStorage.getItem("codex_team") || tokenData.teamName || null,
        isAdmin: Boolean(tokenData.isAdmin || tokenData.role === "admin"),
        role: tokenData.role || (tokenData.isAdmin ? "admin" : "member"),
      },
      token,
      isAuthenticated: true,
    };
  } catch {
    clearTeamSession();
    return {
      user: { username: null, teamName: null, isAdmin: false },
      token: null,
      isAuthenticated: false,
    };
  }
};

const authSlice = createSlice({
  name: "auth",
  initialState: {
    ...getInitialAuthState(),
    isLoading: false,
    error: null,
  },
  reducers: {
    setTeamSession: (state, action) => {
      const { user, token } = action.payload || {};
      if (token) {
        localStorage.setItem("codex_token", token);
      }
      if (user?.teamName) {
        localStorage.setItem("codex_team", user.teamName);
      }
      if (user?.username || user?.adminName) {
        localStorage.setItem("codex_username", user.username || user.adminName);
      }
      state.user = user || state.user;
      state.token = token || state.token;
      state.isAuthenticated = !!token;
      state.error = null;
      state.isLoading = false;
    },
    logout: (state) => {
      state.user = { username: null, teamName: null, isAdmin: false };
      state.token = null;
      state.isAuthenticated = false;
      state.error = null;
      clearTeamSession();
      disconnectSharedSocket();
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.isLoading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.isAuthenticated = true;
        state.error = null;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(registerUser.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state) => {
        state.isLoading = false;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(REHYDRATE, (state) => {
        // Prevent stuck loading state or stale auth after expired/missing token
        state.isLoading = false;
        const validToken = getValidTeamToken();
        if (!validToken) {
          state.user = { username: null, teamName: null, isAdmin: false };
          state.token = null;
          state.isAuthenticated = false;
          clearTeamSession();
        } else {
          state.token = validToken;
          state.isAuthenticated = true;
          if (state.user && typeof state.user.isAdmin !== "boolean") {
            try {
              const payload = JSON.parse(atob(validToken.split(".")[1]));
              state.user.isAdmin = Boolean(
                payload.isAdmin || payload.role === "admin",
              );
            } catch {
              state.user.isAdmin = false;
            }
          }
        }
      });
  },
});

export const { setTeamSession, logout, clearError } = authSlice.actions;
export default authSlice.reducer;
